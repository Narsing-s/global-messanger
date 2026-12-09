// Global Messenger — full-stack Messenger experience.
// Authentication, conversations, groups, folders and messages are server-backed.
// The browser keeps only the active session token needed by the existing API.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createMessengerSocket, type Socket } from './services/socket';
import ProductCenter from './components/ProductCenter';
import StoriesCenter from './components/StoriesCenter';
import ProfileSheet from './components/ProfileSheet';
import './features';
import { readDraft, saveDraft } from './draft-store.js';
import { LoadingState } from './LoadingState';
import {
  Archive, Bell, Check, CheckCheck, ChevronLeft, CirclePlay, Copy, Heart, Mic, LogIn, LogOut,
  MessageCircle, MoreVertical, Paperclip, Plus, Search, Send, Settings, Phone, Video, LayoutGrid,
  ShieldCheck, Smile, Star, Sun, Moon, Trash2, UserPlus, Users, X
} from 'lucide-react';
import { api, auth } from './api';
import './styles.css';
import './ui-polish.css';
import './premium-social.css';

type User={id:string;username:string;displayName:string;avatarUrl?:string|null;lastSeenAt?:string|null};
type Member={user:User;favoriteAt?:string|null;archivedAt?:string|null;lastReadAt?:string|null};
type Message={id:string;conversationId:string;senderId:string;body:string;createdAt:string;editedAt?:string|null;deletedAt?:string|null;sender?:User;type?:string;reactions?:{emoji:string;count:number;reactedByMe:boolean}[];storyId?:string|null;storyBody?:string;storyMediaType?:string|null;storyTheme?:string|null;attachmentUrl?:string|null;attachmentName?:string|null;attachmentMime?:string|null;attachmentSize?:number|null;replyToId?:string|null};
type Chat={id:string;isGroup:boolean;title?:string|null;members:Member[];messages?:Message[];favorite?:boolean;archived?:boolean;unreadCount?:number};
type Folder='all'|'unread'|'groups'|'favorites'|'archived';
const normalizeChat=(c:any):Chat=>({...c,favorite:!!(c.favorite ?? c.members?.some((m:any)=>m.favoriteAt)),archived:!!(c.archived ?? c.members?.some((m:any)=>m.archivedAt)),unreadCount:Number(c.unreadCount??0)});

const initials=(s:string)=>s.trim().split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase()||'GM';
const time=(v?:string)=>v?new Date(v).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}):'';
const nameOf=(c:Chat,me:string)=>c.isGroup?(c.title||'Group'):(c.members.find(m=>m.user.id!==me)?.user.displayName||'Conversation');

function Avatar({user,name,size='md'}:{user?:User|null;name?:string;size?:string}) {
  const label=name||user?.displayName||'Global Messenger';
  return <div className={'avatar '+size}>{user?.avatarUrl?<img src={user.avatarUrl} alt="" />:initials(label)}</div>;
}

function Auth({onLogin}:{onLogin:(u:User,t:string)=>void}) {
  const [register,setRegister]=useState(false),[name,setName]=useState(''),[email,setEmail]=useState('');
  const [password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function submit(e:React.FormEvent){
    e.preventDefault(); setError('');
    if(register&&password!==confirm)return setError('Passwords do not match');
    if(!email.trim())return setError('Email is required');
    setBusy(true);
    try{
      const cleanEmail=email.trim().toLowerCase();
      const derivedUsername=cleanEmail.split('@')[0].replace(/[^a-z0-9_.-]/g,'').slice(0,24)||`user${Date.now()}`;
      const d=register
        ? await auth.register({username:derivedUsername,displayName:name.trim()||derivedUsername,email:cleanEmail,password})
        : await auth.login(cleanEmail,password);
      if((d as any).confirmationRequired){setError('Account created. Check your email to confirm your address, then log in.');return;}
      if(!(d as any).token||!(d as any).user)throw Error('Supabase did not return an active session.');
      localStorage.setItem('gm_token',(d as any).token);localStorage.setItem('gm_user',JSON.stringify((d as any).user));onLogin((d as any).user,(d as any).token);
    }catch(e:any){setError(e instanceof TypeError?'Cannot reach the messaging server. Check the API connection and CORS configuration, then retry.':e.message||'Authentication failed')}finally{setBusy(false)}
  }
  return <div className="auth-page"><form className="auth-card" onSubmit={submit}>
    <div className="brand"><div className="brand-mark"><MessageCircle/></div><div><b>Global Messenger</b><small>Connect · Chat · Share</small></div></div>
    <h1>{register?'Create your account':'Welcome back'}</h1><p>{register?'Create a real Messenger account and start chatting.':'Sign in to your conversations. Use your email and password.'}</p>
    {register&&<input value={name} onChange={e=>setName(e.target.value)} placeholder="Name" autoComplete="name" />}
    <input value={email} onChange={e=>setEmail(e.target.value)} placeholder="Email" type="email" autoComplete="email" />
    <input value={password} onChange={e=>setPassword(e.target.value)} placeholder="Password (8+ characters)" type="password" autoComplete={register?'new-password':'current-password'} />
    {register&&<input value={confirm} onChange={e=>setConfirm(e.target.value)} placeholder="Confirm password" type="password" autoComplete="new-password" />}
    {error&&<div className="error">{error}</div>}
    <button className="primary big" disabled={busy}>{busy?<LoadingState label="Working…" />:register?<><UserPlus/> Create account</>:<><LogIn/> Login</>}</button>
    <button type="button" className="link-button" onClick={()=>{setRegister(!register);setError('')}}>{register?'Already have an account? Login':'New here? Create an account'}</button>
    <div className="security-note"><ShieldCheck/> Your conversations are stored in your Messenger account and synced across signed-in devices.</div>
  </form></div>
}
function App(){
  const [user,setUser]=useState<User|null>(null),[chats,setChats]=useState<Chat[]>([]),[active,setActive]=useState<Chat|null>(null);
  const [messages,setMessages]=useState<Message[]>([]),[query,setQuery]=useState(''),[people,setPeople]=useState<User[]>([]),[peopleSearchDone,setPeopleSearchDone]=useState(false);
  const [text,setText]=useState(''),[folder,setFolder]=useState<Folder>('all'),[socket,setSocket]=useState<Socket|null>(null);
  const [error,setError]=useState(''),[typing,setTyping]=useState(false),[mobile,setMobile]=useState(false);
  const [theme,setTheme]=useState<'light'|'dark'>(()=>localStorage.getItem('gm_theme')==='dark'?'dark':'light');
  useEffect(()=>{document.documentElement.dataset.gmTheme=theme;localStorage.setItem('gm_theme',theme)},[theme]);
  const [groupOpen,setGroupOpen]=useState(false),[groupTitle,setGroupTitle]=useState(''),[groupUsers,setGroupUsers]=useState<User[]>([]);
  const [menu,setMenu]=useState(false),[settingsOpen,setSettingsOpen]=useState(false),[productOpen,setProductOpen]=useState(false);
  const [emoji,setEmoji]=useState(false),[reaction,setReaction]=useState<string|null>(null),[reply,setReply]=useState<Message|null>(null);
  const [editing,setEditing]=useState<Message|null>(null),[presence,setPresence]=useState<Record<string,boolean>>({});
  const [profilePerson,setProfilePerson]=useState<User|null>(null),[recording,setRecording]=useState(false);
  const fileRef=useRef<HTMLInputElement>(null),typingTimer=useRef<number | undefined>(undefined),recorderRef=useRef<MediaRecorder|null>(null),recordingChunks=useRef<Blob[]>([]);
  const [draftReadyFor,setDraftReadyFor]=useState<string|null>(null);

  useEffect(()=>{const t=localStorage.getItem('gm_token'),u=localStorage.getItem('gm_user');if(t&&u){try{setUser(JSON.parse(u));}catch{localStorage.removeItem('gm_token');localStorage.removeItem('gm_user')}}},[]);
  // Keep unsent drafts per account and conversation in sessionStorage only.
  // This avoids adding plaintext drafts to persistent localStorage or the database.
  useEffect(()=>{
    if(!user?.id||!active?.id){setDraftReadyFor(null);setText('');return;}
    setDraftReadyFor(null);
    setText(readDraft(user.id,active.id));
    setDraftReadyFor(active.id);
  },[user?.id,active?.id]);
  useEffect(()=>{
    if(!user?.id||!active?.id||editing||draftReadyFor!==active.id)return;
    saveDraft(user.id,active.id,text);
  },[text,active?.id,user?.id,editing,draftReadyFor]);
  useEffect(()=>{if(!user)return; let alive=true;
    api.conversations().then((d:any)=>alive&&setChats(Array.isArray(d)?d.map(normalizeChat):[])).catch(e=>setError(e.message));
    const s=createMessengerSocket(localStorage.getItem('gm_token')||'');
    (window as any).__gmMessengerSocket=s;
    s.on('call:signal',(signal:any)=>window.dispatchEvent(new CustomEvent('gm:call-signal',{detail:signal})));
    s.on('connect',()=>setError(''));s.on('connect_error',(e:any)=>setError(e.message||'Realtime connection failed'));
    s.on('presence:update',(d:any)=>d?.userId&&setPresence(p=>({...p,[d.userId]:!!d.online})));
    s.on('typing',(d:any)=>d?.userId!==user.id&&setTyping(!!d.typing));
    s.on('message:new',(m:Message)=>{setMessages(p=>p.some(x=>x.id===m.id)?p:[...p,m].sort((a,b)=>+new Date(a.createdAt)-+new Date(b.createdAt)));setChats(p=>p.map(c=>c.id===m.conversationId?{...c,messages:[m,...(c.messages||[]).filter(x=>x.id!==m.id)].slice(0,1)}:c));api.conversations().then((d:any)=>setChats(Array.isArray(d)?d.map(normalizeChat):[])).catch(()=>{});});
    s.on('message:updated',(m:Message)=>setMessages(p=>p.map(x=>x.id===m.id?m:x)));
    s.on('message:deleted',(d:any)=>setMessages(p=>p.map(x=>x.id===d.id?{...x,body:'',deletedAt:d.deletedAt}:x)));
    s.on('inbox:message',()=>api.conversations().then((d:any)=>setChats(Array.isArray(d)?d.map(normalizeChat):[])).catch(()=>{}));
    const storyMessageHandler=(event:Event)=>{const detail=(event as CustomEvent).detail||{};const message=(detail.message||detail) as Message|undefined;const conversation=detail.conversation;if(!message?.id)return;setMessages(p=>p.some(x=>x.id===message.id)?p:[...p,message].sort((a,b)=>+new Date(a.createdAt)-+new Date(b.createdAt)));setChats(p=>{const current=p.find(c=>c.id===message.conversationId);const base=conversation?normalizeChat(conversation):current;if(!base)return p;const updated={...base,messages:[message,...(base.messages||[]).filter(x=>x.id!==message.id)].slice(0,1)};return [updated,...p.filter(c=>c.id!==updated.id)]});};window.addEventListener('gm:story-message',storyMessageHandler);
    s.on('reaction:update',()=>{if(active)setActive({...active})});
    setSocket(s);return()=>{alive=false;window.removeEventListener('gm:story-message',storyMessageHandler);if((window as any).__gmMessengerSocket===s)delete (window as any).__gmMessengerSocket;s.disconnect()};
  },[user?.id]);
  useEffect(()=>{if(!active)return;let alive=true;setTyping(false);socket?.emit('conversation:join',active.id);api.messages(active.id,100).then((d:any)=>alive&&setMessages(Array.isArray(d)?d:[])).catch(e=>alive&&setError(e.message));api.read(active.id).catch(()=>{});setChats(p=>p.map(c=>c.id===active.id?{...c,unreadCount:0}:c));const refreshReceipts=()=>api.conversation(active.id).then((c:any)=>{if(!alive)return;const next=normalizeChat(c);setActive(current=>current?.id===next.id?next:current);setChats(p=>p.map(item=>item.id===next.id?{...item,...next}:item))}).catch(()=>{});const receiptTimer=window.setInterval(refreshReceipts,4000);return()=>{alive=false;window.clearInterval(receiptTimer);socket?.emit('conversation:leave',active.id)}},[active?.id,socket]);

  const visible=useMemo(()=>chats.filter(c=>folder==='all'?!c.archived:folder==='archived'?!!c.archived:folder==='favorites'?!!c.favorite:folder==='groups'?c.isGroup:(c.unreadCount||0)>0).filter(c=>{const n=nameOf(c,user?.id||'').toLowerCase();return !query||n.includes(query.toLowerCase())}),[chats,folder,query,user?.id]);
  const activeOther=active?.members.find(m=>m.user.id!==user?.id)?.user;
  async function search(q:string){setQuery(q);if(q.trim().length<2){setPeople([]);setPeopleSearchDone(false);return}setPeopleSearchDone(false);try{setPeople((await api.searchUsers(q)).filter((u:User)=>u.id!==user?.id));setPeopleSearchDone(true)}catch(e:any){setPeople([]);setPeopleSearchDone(true);setError(e.message)}}
  async function openDirect(u:User){try{const c=normalizeChat(await api.direct(u.id));await api.restoreChat(c.id);setChats(p=>[c,...p.filter(x=>x.id!==c.id)]);setActive(c);setPeople([]);setQuery('');setMobile(true)}catch(e:any){setError(e.message)}}
  async function createGroup(){if(!groupTitle.trim()||!groupUsers.length)return;try{const c=normalizeChat(await api.group(groupTitle.trim(),groupUsers.map(u=>u.id)));setChats(p=>[c,...p.filter(x=>x.id!==c.id)]);setActive(c);setGroupOpen(false);setGroupTitle('');setGroupUsers([]);setMobile(true)}catch(e:any){setError(e.message)}}
  async function send(){const body=text.trim();if(!body||!active)return;if(editing){api.editMessage(editing.id,body).catch(e=>setError(e.message));setEditing(null);setText('');return}try{await requestMessage(active.id,body)}catch(e:any){setError(e.message||'Unable to send message')}}
  async function requestMessage(conversationId:string,body:string){const d=await api.sendMessage(conversationId,body,{metadata:{replyToId:reply?.id||null,clientId:crypto.randomUUID()}});setMessages(p=>p.some(x=>x.id===d.id)?p:[...p,d]);setText('');setReply(null);setEmoji(false);return d}
  async function sendFile(f:File){if(!active)return;try{const u=await api.upload(f,undefined,undefined,active.id);const m=await api.sendMessage(active.id,f.name,{type:'file',metadata:{attachmentUrl:u.url,attachmentName:u.name,attachmentMime:u.mime,attachmentSize:u.size},attachment:{path:u.path,name:u.name,mime:u.mime,size:u.size}});setMessages(p=>[...p,m])}catch(e:any){setError(e.message)}}
  async function organize(kind:'favorite'|'archived',value:boolean){if(!active)return;try{await api.organization(active.id,{[kind]:value});setChats(p=>p.map(c=>c.id===active.id?{...c,[kind==='favorite'?'favorite':'archived']:value}:c));setActive(c=>c?{...c,[kind==='favorite'?'favorite':'archived']:value}:c);setMenu(false)}catch(e:any){setError(e.message)}}
  async function clearActiveChat(){if(!active)return;if(!window.confirm('Clear all messages from your view of this chat? Other participants will keep their message history.'))return;try{await api.clearChat(active.id);setMessages(p=>p.filter(m=>m.conversationId!==active.id));setChats(p=>p.map(c=>c.id===active.id?{...c,messages:[],unreadCount:0}:c));setMenu(false)}catch(e:any){setError(e.message||'Unable to clear chat')}}
  async function deleteActiveChat(){if(!active)return;if(!window.confirm('Delete this chat from your chat list? This only hides it for your account. Other participants and their history are not affected.'))return;const id=active.id;try{await api.deleteChat(id);setChats(p=>p.filter(c=>c.id!==id));setMessages(p=>p.filter(m=>m.conversationId!==id));setActive(null);setMenu(false);setMobile(false)}catch(e:any){setError(e.message||'Unable to delete chat')}}
  async function logout(){try{await auth.logout()}catch{}localStorage.removeItem('gm_token');localStorage.removeItem('gm_user');socket?.disconnect();setSocket(null);setUser(null);setChats([]);setActive(null);setMessages([])}
  async function react(m:Message,e:string){try{await api.react(m.id,e);setReaction(null);if(active){const fresh=await api.messages(active.id,100);setMessages(fresh)}}catch(err:any){setError(err.message)}}
  async function startVoice(){if(!active||recording)return;try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});const recorder=new MediaRecorder(stream);recordingChunks.current=[];recorder.ondataavailable=e=>{if(e.data.size)recordingChunks.current.push(e.data)};recorder.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());const blob=new Blob(recordingChunks.current,{type:recorder.mimeType||'audio/webm'});if(blob.size){const file=new File([blob],`voice-${Date.now()}.webm`,{type:blob.type||'audio/webm'});await sendFile(file)}};recorderRef.current=recorder;recorder.start();setRecording(true)}catch(e:any){setError(e.message||'Microphone permission is unavailable')}}
  function stopVoice(){if(recorderRef.current?.state==='recording'){recorderRef.current.stop();setRecording(false)}}
  async function del(m:Message){try{await api.deleteMessage(m.id);setMenu(false)}catch(e:any){setError(e.message)}}

  if(!user)return <Auth onLogin={(u)=>setUser(u)}/>;
  const activeMessages=messages.filter(m=>m.conversationId===active?.id);
  return <div className={'messenger '+(mobile?'mobile-open':'')}>
    <aside className="rail"><button className="rail-avatar profile-trigger" title="Open your profile" onClick={()=>setProfilePerson(user)}><Avatar user={user} size="lg"/></button>
      <nav><button className="active"><MessageCircle/><span>Chats</span></button><button onClick={()=>setGroupOpen(true)}><Users/><span>Groups</span></button><button onClick={()=>window.dispatchEvent(new Event('gm:open-stories'))}><CirclePlay/><span>Stories</span></button><button onClick={()=>setFolder('favorites')}><Star/><span>Favorites</span></button><button onClick={()=>setFolder('archived')}><Archive/><span>Archive</span></button><button onClick={()=>setProductOpen(true)}><LayoutGrid/><span>Product Center</span></button></nav>
      <div className="rail-bottom"><button onClick={()=>setSettingsOpen(true)}><Settings/></button><button onClick={logout}><LogOut/></button></div>
    </aside>
    <section className="chat-list-pane">
      <header className="list-header"><div className="brand"><div className="brand-mark"><MessageCircle/></div><div><b>Global Messenger</b><small>{socket?.connected?'Connected':'Connecting…'}</small></div></div><div className="list-header-actions"><button type="button" aria-label="Open stories" title="Stories" onClick={()=>window.dispatchEvent(new Event('gm:open-stories'))}><CirclePlay/></button><button type="button" aria-label="Open settings" title="Settings" onClick={()=>setSettingsOpen(true)}><Settings/></button></div></header>
      <button className="me-row profile-trigger" onClick={()=>setProfilePerson(user)}><Avatar user={user}/><span><b>{user.displayName}</b><small>@{user.username}</small></span><MoreVertical/></button>
      <StoriesCenter currentUser={user} onProfile={setProfilePerson}/><div className="search"><Search/><input value={query} onChange={e=>search(e.target.value)} placeholder="Search people or chats…"/></div>
      {query.trim().length>=2&&<div className="people"><b>People</b>{people.length>0?people.map(p=><button key={p.id} onClick={()=>{setPeople([]);setProfilePerson(p)}}><Avatar user={p}/><span><strong>{p.displayName}</strong><small>@{p.username}</small></span><Plus/></button>):<div className="people-empty">{peopleSearchDone?'No discoverable profiles found. Check the name or username.':'Searching people…'}</div>}</div>}
      <div className="folders">{(['all','unread','groups','favorites','archived'] as Folder[]).map(f=><button key={f} className={folder===f?'selected':''} onClick={()=>setFolder(f)}>{f==='all'?'All':f[0].toUpperCase()+f.slice(1)}</button>)}</div>
      <div className="chat-list">{visible.map(c=>{const other=c.members.find(m=>m.user.id!==user.id)?.user;const latest=c.messages?.[0];return <button key={c.id} className={'chat '+(active?.id===c.id?'selected':'')} onClick={()=>{setActive(c);setMobile(true)}}><Avatar user={other} name={nameOf(c,user.id)}/><div><div><strong>{nameOf(c,user.id)}</strong><time>{time(latest?.createdAt)}</time></div><p>{latest?.type==='file'?'📎 '+(latest.attachmentName||'File'):latest?.body||'Start a conversation'}</p></div>{c.favorite&&<Star className="star"/>}{(c.unreadCount||0)>0&&<i className="unread"/>}</button>})}{!visible.length&&<div className="empty-list"><MessageCircle/><b>No chats here</b><span>Search for a person to start a conversation.</span></div>}</div>
      <div className="new-actions"><button onClick={()=>document.querySelector<HTMLInputElement>('.search input')?.focus()}><Plus/> New chat</button><button onClick={()=>setGroupOpen(true)}><Users/> New group</button></div>
    </section>
    <main className="conversation">
      {!active?<div className="welcome"><MessageCircle/><h1>Your messages</h1><p>Private and group conversations in one place.</p><div><button className="primary" onClick={()=>document.querySelector<HTMLInputElement>('.search input')?.focus()}><Search/> Find people</button><button onClick={()=>setGroupOpen(true)}><Users/> Create group</button></div></div>:
      <><header className="conversation-head"><button className="back" onClick={()=>setMobile(false)}><ChevronLeft/></button><button className="conversation-profile-trigger" onClick={()=>activeOther&&setProfilePerson(activeOther)} title="View contact profile"><Avatar user={activeOther} name={nameOf(active,user.id)}/></button><div><b>{nameOf(active,user.id)}</b><small>{active.isGroup?active.members.length+' members':activeOther&&presence[activeOther.id]?'Online':'Offline'}</small></div><span className="head-actions">{!active.isGroup&&<><button title="Voice call" onClick={()=>window.dispatchEvent(new CustomEvent('gm:call',{detail:{type:'audio'}}))}><Phone/></button><button title="Video call" onClick={()=>window.dispatchEvent(new CustomEvent('gm:call',{detail:{type:'video'}}))}><Video/></button></>}<button title="Product Center" onClick={()=>setProductOpen(true)}><LayoutGrid/></button><button onClick={()=>setMenu(!menu)}><MoreVertical/></button></span></header>
      {menu&&<div className="chat-menu"><button onClick={()=>organize('favorite',!active.favorite)}><Star/> {active.favorite?'Remove favorite':'Add to favorites'}</button><button onClick={()=>organize('archived',!active.archived)}><Archive/> {active.archived?'Unarchive chat':'Archive chat'}</button><button onClick={()=>navigator.clipboard?.writeText(location.href)}><Copy/> Copy chat link</button><button onClick={clearActiveChat}><Trash2/> Clear chat</button><button className="danger" onClick={deleteActiveChat}><Trash2/> Delete chat</button></div>}
      <div className="messages">{activeMessages.length===0?<div className="empty-conversation"><MessageCircle/><span>No messages yet. Say hello!</span></div>:activeMessages.map(m=><Bubble key={m.id} m={m} own={m.senderId===user.id} receipt={(()=>{const recipients=active.members.filter(member=>member.user.id!==user.id);const allRead=recipients.length>0&&recipients.every(member=>!!member.lastReadAt&&new Date(member.lastReadAt).getTime()>=new Date(m.createdAt).getTime());const allOnline=recipients.length>0&&recipients.every(member=>!!presence[member.user.id]);return allRead?"read":allOnline?"delivered":"sent"})()} onReply={()=>setReply(m)} onEdit={()=>{setEditing(m);setText(m.body)}} onDelete={()=>del(m)} reaction={reaction===m.id} onReact={()=>setReaction(reaction===m.id?null:m.id)} onEmoji={e=>react(m,e)} replyMessage={m.replyToId?activeMessages.find(x=>x.id===m.replyToId):undefined}/>)}</div>
      <div className="composer-area">{reply&&<div className="context">Replying to {reply.sender?.displayName||'message'}: {(reply.body||'Attachment').slice(0,90)}<button onClick={()=>setReply(null)}><X/></button></div>}{editing&&<div className="context">Editing message<button onClick={()=>{setEditing(null);setText('')}}><X/></button></div>}
        <div className="composer"><input ref={fileRef} hidden type="file" onChange={e=>e.target.files?.[0]&&sendFile(e.target.files[0])}/><button onClick={()=>fileRef.current?.click()} title="Attach file"><Paperclip/></button><button onClick={recording?stopVoice:startVoice} title={recording?'Stop voice message':'Record voice message'} className={recording?'recording':''}><Mic/></button><button onClick={()=>setEmoji(!emoji)}><Smile/></button><input value={text} onChange={e=>{setText(e.target.value);if(socket?.connected){socket.emit('typing',{conversationId:active.id,typing:!!e.target.value.trim()});window.clearTimeout(typingTimer.current);typingTimer.current=window.setTimeout(()=>socket.emit('typing',{conversationId:active.id,typing:false}),1000)}}} onKeyDown={e=>e.key==='Enter'&&!e.shiftKey&&send()} placeholder="Type a message…"/><button className="send" onClick={send}><Send/></button></div>
        {emoji&&<div className="emoji">{['😀','😂','😍','😊','😎','👍','❤️','🔥','🎉','👏','🙏','💯','✨','🚀','🤣','😮'].map(e=><button key={e} onClick={()=>{setText(t=>t+e);setEmoji(false)}}>{e}</button>)}</div>}
        {text.trim()&&!editing&&<small className="draft-hint" role="status">Draft saved on this device for this conversation.</small>}
        {typing&&<small className="typing">Someone is typing…</small>}{error&&<div className="error inline">{error}<button onClick={()=>setError('')}><X/></button></div>}
      </div></>}
    </main>
    {profilePerson&&<ProfileSheet person={profilePerson} isSelf={profilePerson.id===user.id} online={!!presence[profilePerson.id]} onClose={()=>setProfilePerson(null)} onMessage={p=>{setProfilePerson(null);openDirect(p)}} onCall={kind=>window.dispatchEvent(new CustomEvent('gm:call',{detail:{type:kind}}))} onProfileUpdated={p=>{setUser(p);localStorage.setItem('gm_user',JSON.stringify(p));}}/>}
    {settingsOpen&&<Modal title="Settings" onClose={()=>setSettingsOpen(false)}><button type="button" className="setting theme-setting" onClick={()=>setTheme(theme==='dark'?'light':'dark')}><span className="setting-icon">{theme==='dark'?<Sun/>:<Moon/>}</span><span><b>Appearance · {theme==='dark'?'Dark':'Light'}</b><small>Switch between light and dark themes. Your choice is saved on this device.</small></span><strong>{theme==='dark'?'Light mode':'Dark mode'}</strong></button><div className="setting"><Bell/><div><b>Notifications</b><small>Realtime message notifications are enabled when supported.</small></div></div><div className="setting"><ShieldCheck/><div><b>Account security</b><small>Use a strong password and sign out of shared devices.</small></div></div><button className="danger big" onClick={logout}><LogOut/> Log out</button></Modal>}
    {productOpen&&<ProductCenter onClose={()=>setProductOpen(false)} user={user} chats={chats} activeChat={active}/>}
    {groupOpen&&<GroupModal title={groupTitle} setTitle={setGroupTitle} users={groupUsers} setUsers={setGroupUsers} onCreate={createGroup} onClose={()=>setGroupOpen(false)}/>}
  </div>
}

function Bubble({m,own,receipt,onReply,onEdit,onDelete,reaction,onReact,onEmoji,replyMessage}:{m:Message;own:boolean;receipt:'sent'|'delivered'|'read';onReply:()=>void;onEdit:()=>void;onDelete:()=>void;reaction:boolean;onReact:()=>void;onEmoji:(e:string)=>void;replyMessage?:Message}){
  return <div className={'bubble-row '+(own?'own':'')}><div className={'bubble '+(m.type==='story_reaction'?'story-reaction-bubble':'')}>{m.type==='story_reaction'&&<div className="story-reaction-context"><b>Reacted to your story</b>{m.storyBody&&<span>{m.storyBody}</span>}{m.storyMediaType&&m.storyMediaType!=='text'&&<small>{m.storyMediaType==='video'?'Video story':'Photo story'}</small>}</div>}{replyMessage&&<div className="quoted-message"><b>{replyMessage.sender?.displayName||'Reply'}</b><span>{replyMessage.body||'Attachment'}</span></div>}{m.deletedAt?<i>Message deleted</i>:m.attachmentUrl?<>{m.attachmentMime?.startsWith('image/')?<img src={m.attachmentUrl} alt={m.attachmentName||'image'}/>:m.attachmentMime?.startsWith('audio/')?<audio controls preload="metadata" src={m.attachmentUrl}/>:<a href={m.attachmentUrl} target="_blank" rel="noreferrer"><Paperclip/> {m.attachmentName||'Download file'}</a>}{m.attachmentMime?.startsWith('audio/')?null:m.body!=='Image'&&<p>{m.body}</p>}</>:<p>{m.body}</p>}{!!m.reactions?.length&&<div className="message-reactions">{m.reactions.map(r=><span key={r.emoji} className={r.reactedByMe?'mine':''}>{r.emoji} {r.count}</span>)}</div>}<small>{time(m.createdAt)} {own&&<span className={'message-receipt '+receipt} title={receipt==='read'?'Read':receipt==='delivered'?'Delivered':'Sent'}>{receipt==='sent'?<Check/>:<CheckCheck/>}</span>}</small><button className="bubble-more" onClick={onReact}><Heart/></button>{reaction&&<div className="reaction">{['❤️','👍','😂','😮','😢','🔥'].map(e=><button key={e} onClick={()=>onEmoji(e)}>{e}</button>)}</div>}<div className="bubble-actions"><button onClick={onReply}>Reply</button>{own&&<><button onClick={onEdit}>Edit</button><button onClick={onDelete}>Delete</button></>}</div></div></div>
}

function Modal({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode}){return <div className="modal-backdrop"><div className="modal"><header><b>{title}</b><button onClick={onClose}><X/></button></header><div className="modal-body">{children}</div></div></div>}

function GroupModal({title,setTitle,users,setUsers,onCreate,onClose}:{title:string;setTitle:(v:string)=>void;users:User[];setUsers:(v:User[])=>void;onCreate:()=>void;onClose:()=>void}){
 const [q,setQ]=useState(''),[found,setFound]=useState<User[]>([]);
 async function search(){if(q.trim().length<2)return;try{setFound(await api.searchUsers(q))}catch{}}
 return <div className="modal-backdrop"><div className="modal"><header><b>Create group</b><button onClick={onClose}><X/></button></header><div className="modal-body"><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Group name"/><div className="group-search"><input value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>e.key==='Enter'&&search()} placeholder="Search people"/><button onClick={search}><Search/></button></div><div className="selected-users">{users.map(u=><button key={u.id} onClick={()=>setUsers(users.filter(x=>x.id!==u.id))}><Avatar user={u} size="sm"/>{u.displayName}<X/></button>)}</div><div className="results">{found.map(u=><button key={u.id} onClick={()=>{if(!users.some(x=>x.id===u.id))setUsers([...users,u])}}><Avatar user={u} size="sm"/><span>{u.displayName}<small>@{u.username}</small></span><Plus/></button>)}</div><button className="primary big" disabled={!title.trim()||!users.length} onClick={onCreate}><Users/> Create group</button></div></div></div>
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);

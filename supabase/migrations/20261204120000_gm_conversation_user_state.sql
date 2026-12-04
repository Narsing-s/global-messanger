-- Per-user chat visibility and clear-history markers.
-- This migration never deletes conversations, messages, attachments or other users' data.
create table if not exists public.gm_conversation_user_state (
  conversation_id uuid not null references public.gm_conversations(id) on delete cascade,
  user_id uuid not null references public.gm_profiles(id) on delete cascade,
  hidden_at timestamptz,
  cleared_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index if not exists gm_conversation_user_state_user_idx
  on public.gm_conversation_user_state(user_id, updated_at desc);

alter table public.gm_conversation_user_state enable row level security;

drop policy if exists "gm users manage own conversation state" on public.gm_conversation_user_state;
create policy "gm users manage own conversation state"
  on public.gm_conversation_user_state
  for all to authenticated
  using (user_id = public.gm_current_profile_id())
  with check (
    user_id = public.gm_current_profile_id()
    and public.gm_is_conversation_member(conversation_id)
  );

grant select, insert, update, delete on public.gm_conversation_user_state to authenticated;

comment on table public.gm_conversation_user_state is
  'Per-user inbox hiding and clear-history markers; does not delete shared conversation or message records.';
comment on column public.gm_conversation_user_state.hidden_at is
  'Hide this conversation for this user until a newer message arrives or the user reopens it.';
comment on column public.gm_conversation_user_state.cleared_at is
  'Hide messages at or before this timestamp for this user only.';

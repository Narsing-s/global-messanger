-- Structural verification for per-user delete-chat / clear-chat state.
-- Run after applying 20261204120000_gm_conversation_user_state.sql in a disposable DB.
do $$
declare
  v_rls boolean;
  v_policy_count integer;
  v_select boolean;
  v_insert boolean;
  v_update boolean;
begin
  select c.relrowsecurity into v_rls
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relname='gm_conversation_user_state';
  if v_rls is distinct from true then
    raise exception 'RLS must be enabled on gm_conversation_user_state';
  end if;

  select count(*) into v_policy_count
  from pg_policies
  where schemaname='public'
    and tablename='gm_conversation_user_state'
    and policyname='gm users manage own conversation state';
  if v_policy_count <> 1 then
    raise exception 'Expected exactly one owner-scoped state policy';
  end if;

  select has_table_privilege('authenticated','public.gm_conversation_user_state','SELECT'),
         has_table_privilege('authenticated','public.gm_conversation_user_state','INSERT'),
         has_table_privilege('authenticated','public.gm_conversation_user_state','UPDATE')
    into v_select,v_insert,v_update;
  if not v_select or not v_insert or not v_update then
    raise exception 'Authenticated users need SELECT/INSERT/UPDATE for their own state';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='gm_conversation_user_state'
      and column_name='hidden_at' and data_type='timestamp with time zone'
  ) then raise exception 'hidden_at timestamptz column missing'; end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='gm_conversation_user_state'
      and column_name='cleared_at' and data_type='timestamp with time zone'
  ) then raise exception 'cleared_at timestamptz column missing'; end if;
end $$;

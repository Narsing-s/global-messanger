-- Replace table-wide membership SELECT with the exact safe columns the client uses.
-- This closes direct PostgREST access to last_read_at; the RPCs remain the only read path.
-- Existing self-update permission for last_read_at is intentionally preserved.
REVOKE SELECT ON TABLE public.gm_conversation_members FROM authenticated;
GRANT SELECT (conversation_id, user_id, joined_at)
  ON TABLE public.gm_conversation_members
  TO authenticated;
REVOKE SELECT (last_read_at)
  ON TABLE public.gm_conversation_members
  FROM authenticated;

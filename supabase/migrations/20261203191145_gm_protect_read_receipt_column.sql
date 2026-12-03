-- Protect the read marker at the database privilege layer.
-- App reads now use the membership-checked, privacy-aware RPCs.
-- Preserve authenticated users' existing ability to update their own marker.
REVOKE SELECT (last_read_at)
  ON TABLE public.gm_conversation_members
  FROM authenticated;

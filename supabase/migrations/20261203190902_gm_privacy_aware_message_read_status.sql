-- Privacy-safe message read status for Global Messenger.
-- This is additive: it does not alter existing tables, rows, RLS policies, or message flows.
-- The function returns per-member read markers only when that member allows read receipts.

CREATE OR REPLACE FUNCTION public.gm_message_read_status(target_message uuid)
RETURNS TABLE (user_id uuid, last_read_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_profile_id uuid;
  v_conversation_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT p.id
    INTO v_profile_id
    FROM public.gm_profiles AS p
   WHERE p.auth_user_id = auth.uid();

  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'Messenger profile not found';
  END IF;

  SELECT m.conversation_id
    INTO v_conversation_id
    FROM public.gm_messages AS m
   WHERE m.id = target_message;

  IF v_conversation_id IS NULL THEN
    RAISE EXCEPTION 'Message not found';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.gm_conversation_members AS mine
     WHERE mine.conversation_id = v_conversation_id
       AND mine.user_id = v_profile_id
  ) THEN
    RAISE EXCEPTION 'Conversation access denied';
  END IF;

  RETURN QUERY
  SELECT member.user_id, member.last_read_at
    FROM public.gm_conversation_members AS member
    LEFT JOIN public.gm_privacy_settings AS privacy
      ON privacy.user_id = member.user_id
   WHERE member.conversation_id = v_conversation_id
     AND (
       member.user_id = v_profile_id
       OR COALESCE(privacy.read_receipts, true)
     )
   ORDER BY member.joined_at;
END;
$$;

REVOKE ALL ON FUNCTION public.gm_message_read_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gm_message_read_status(uuid) TO authenticated;

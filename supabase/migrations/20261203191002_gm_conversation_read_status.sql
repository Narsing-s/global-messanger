-- Batch, privacy-aware read markers for conversation lists and chat details.
-- Additive only: no existing tables, rows, RLS policies, storage buckets, or jobs are changed.
CREATE OR REPLACE FUNCTION public.gm_conversation_read_status(target_conversations uuid[])
RETURNS TABLE (conversation_id uuid, user_id uuid, last_read_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
  v_profile_id uuid;
  v_requested uuid[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT p.id INTO v_profile_id
    FROM public.gm_profiles AS p
   WHERE p.auth_user_id = auth.uid();

  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'Messenger profile not found';
  END IF;

  SELECT COALESCE(array_agg(DISTINCT requested_id), ARRAY[]::uuid[])
    INTO v_requested
    FROM unnest(COALESCE(target_conversations, ARRAY[]::uuid[])) AS requested(requested_id)
   WHERE requested_id IS NOT NULL;

  IF EXISTS (
    SELECT 1
      FROM unnest(v_requested) AS requested(conversation_id)
     WHERE NOT EXISTS (
       SELECT 1
         FROM public.gm_conversation_members AS mine
        WHERE mine.conversation_id = requested.conversation_id
          AND mine.user_id = v_profile_id
     )
  ) THEN
    RAISE EXCEPTION 'Conversation access denied';
  END IF;

  RETURN QUERY
  SELECT member.conversation_id, member.user_id, member.last_read_at
    FROM public.gm_conversation_members AS member
    LEFT JOIN public.gm_privacy_settings AS privacy
      ON privacy.user_id = member.user_id
   WHERE member.conversation_id = ANY(v_requested)
     AND (
       member.user_id = v_profile_id
       OR COALESCE(privacy.read_receipts, true)
     )
   ORDER BY member.conversation_id, member.joined_at;
END;
$$;

REVOKE ALL ON FUNCTION public.gm_conversation_read_status(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gm_conversation_read_status(uuid[]) TO authenticated;

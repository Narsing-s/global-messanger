-- Structural/security verification for batched conversation read status.
-- Read-only: this test does not modify application records.
DO $$
DECLARE v_definition text;
BEGIN
  IF to_regprocedure('public.gm_conversation_read_status(uuid[])') IS NULL THEN
    RAISE EXCEPTION 'Missing gm_conversation_read_status(uuid[])';
  END IF;

  SELECT pg_get_functiondef('public.gm_conversation_read_status(uuid[])'::regprocedure)
    INTO v_definition;

  IF position('SECURITY DEFINER' IN upper(v_definition)) = 0
     OR position('auth.uid()' IN v_definition) = 0
     OR position('gm_conversation_members' IN v_definition) = 0
     OR position('read_receipts' IN v_definition) = 0
     OR position('Conversation access denied' IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Required authorization/privacy checks are missing';
  END IF;

  IF has_function_privilege('anon', 'public.gm_conversation_read_status(uuid[])', 'EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous users must not execute the RPC';
  END IF;

  IF NOT has_function_privilege('authenticated', 'public.gm_conversation_read_status(uuid[])', 'EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated users must be able to execute the RPC';
  END IF;
END
$$;

SELECT
  has_function_privilege('anon', 'public.gm_conversation_read_status(uuid[])', 'EXECUTE') AS anon_can_execute,
  has_function_privilege('authenticated', 'public.gm_conversation_read_status(uuid[])', 'EXECUTE') AS authenticated_can_execute;

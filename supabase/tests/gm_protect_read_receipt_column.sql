-- Verify read markers cannot be selected directly by authenticated clients,
-- while the existing self-update and safe membership columns remain available.
DO $$
BEGIN
  IF has_table_privilege('authenticated','public.gm_conversation_members','SELECT') THEN
    RAISE EXCEPTION 'Table-wide membership SELECT must be revoked';
  END IF;

  IF has_column_privilege('authenticated','public.gm_conversation_members','last_read_at','SELECT') THEN
    RAISE EXCEPTION 'Direct SELECT of last_read_at must be revoked';
  END IF;

  IF NOT has_column_privilege('authenticated','public.gm_conversation_members','last_read_at','UPDATE') THEN
    RAISE EXCEPTION 'Authenticated users must retain the existing read-marker update path';
  END IF;

  IF NOT has_column_privilege('authenticated','public.gm_conversation_members','conversation_id','SELECT')
     OR NOT has_column_privilege('authenticated','public.gm_conversation_members','user_id','SELECT')
     OR NOT has_column_privilege('authenticated','public.gm_conversation_members','joined_at','SELECT') THEN
    RAISE EXCEPTION 'Safe membership columns must remain selectable';
  END IF;
END
$$;

SELECT
  has_table_privilege('authenticated','public.gm_conversation_members','SELECT') AS has_table_select,
  has_column_privilege('authenticated','public.gm_conversation_members','last_read_at','SELECT') AS can_select_read_marker,
  has_column_privilege('authenticated','public.gm_conversation_members','last_read_at','UPDATE') AS can_update_read_marker,
  has_column_privilege('authenticated','public.gm_conversation_members','conversation_id','SELECT') AS can_select_conversation_id;

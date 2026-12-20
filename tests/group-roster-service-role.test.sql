-- Local fixture grants approximate the existing production service-role grants.
GRANT USAGE ON SCHEMA public, extensions TO service_role;
GRANT SELECT, UPDATE ON public.groups TO service_role;
GRANT SELECT, INSERT, DELETE ON public.group_members TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.group_members_id_seq TO service_role;

SET ROLE service_role;
DO $$
BEGIN
  IF NOT public.lkc_verify_group_credential_v1('A組', 'TEST-CODE-A') THEN
    RAISE EXCEPTION 'service role could not verify test credential';
  END IF;
  PERFORM public.lkc_replace_group_members_authorized_v1('A組', 'TEST-CODE-A', '[{"uid":"LK004","name":"測試成員"}]'::jsonb, false);
END
$$;
RESET ROLE;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.group_members WHERE group_name='A組' AND uid='LK004') THEN
    RAISE EXCEPTION 'service role transaction failed';
  END IF;
END
$$;

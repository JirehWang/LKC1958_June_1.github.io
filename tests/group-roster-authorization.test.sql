INSERT INTO lkc_private.group_credentials (group_name, credential_hash)
VALUES ('A組', extensions.crypt('TEST-CODE-A', extensions.gen_salt('bf')))
ON CONFLICT (group_name) DO UPDATE SET credential_hash = EXCLUDED.credential_hash;
DELETE FROM public.group_members WHERE group_name='A組';
INSERT INTO public.group_members (group_name, uid, name, role)
VALUES ('A組', 'LK001', '原有成員', '小羊');

DO $$
BEGIN
  IF public.lkc_verify_group_credential_v1('A組', 'TEST-CODE-A') IS DISTINCT FROM true
     OR public.lkc_verify_group_credential_v1('A組', 'WRONG') IS DISTINCT FROM false
     OR public.lkc_verify_group_credential_v1('B組', 'TEST-CODE-A') IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'group authorization is not scoped to the requested group';
  END IF;
  BEGIN
    PERFORM public.lkc_replace_group_members_authorized_v1('A組', 'WRONG', '[{"uid":"LK999","name":"不應寫入"}]'::jsonb, false);
    RAISE EXCEPTION 'expected authorization rejection';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF NOT EXISTS (SELECT 1 FROM public.group_members WHERE group_name='A組' AND uid='LK001') THEN
    RAISE EXCEPTION 'unauthorized request changed original roster';
  END IF;
  PERFORM public.lkc_replace_group_members_authorized_v1('A組', 'TEST-CODE-A', '[{"uid":"LK003","name":"允許寫入"}]'::jsonb, false);
  IF NOT EXISTS (SELECT 1 FROM public.group_members WHERE group_name='A組' AND uid='LK003') THEN
    RAISE EXCEPTION 'authorized request failed';
  END IF;
  IF has_function_privilege('anon', 'public.lkc_verify_group_credential_v1(text,text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.lkc_replace_group_members_authorized_v1(text,text,jsonb,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'untrusted database role can call server-only authorization functions';
  END IF;
END
$$;

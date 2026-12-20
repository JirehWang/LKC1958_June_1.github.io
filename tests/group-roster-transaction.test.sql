DO $$
BEGIN
  BEGIN
    PERFORM public.lkc_replace_group_members_v1('A組', '[{"uid":"LK003","name":"新成員","role":"TEST_FAILURE"}]'::jsonb, false);
    RAISE EXCEPTION 'expected constraint failure';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  IF NOT EXISTS (SELECT 1 FROM public.group_members WHERE group_name = 'A組' AND uid = 'LK001') THEN
    RAISE EXCEPTION 'failed replacement lost original roster';
  END IF;
  BEGIN
    PERFORM public.lkc_replace_group_members_v1('A組', '[]'::jsonb, false);
    RAISE EXCEPTION 'expected empty-roster rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  IF NOT EXISTS (SELECT 1 FROM public.group_members WHERE group_name = 'A組' AND uid = 'LK001') THEN
    RAISE EXCEPTION 'empty-roster rejection lost original roster';
  END IF;
  BEGIN
    PERFORM public.lkc_replace_group_members_v1('A組', '[{"uid":"LK003","name":"甲"},{"uid":"lk003","name":"乙"}]'::jsonb, false);
    RAISE EXCEPTION 'expected duplicate rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  IF NOT EXISTS (SELECT 1 FROM public.group_members WHERE group_name = 'A組' AND uid = 'LK001') THEN
    RAISE EXCEPTION 'duplicate rejection lost original roster';
  END IF;
  PERFORM public.lkc_replace_group_members_v1('A組', '[{"uid":"LK003","name":"新成員","role":"小羊"}]'::jsonb, false);
  IF (SELECT count(*) FROM public.group_members WHERE group_name = 'A組' AND uid = 'LK003') <> 1
     OR EXISTS (SELECT 1 FROM public.group_members WHERE group_name = 'A組' AND uid = 'LK001')
     OR NOT EXISTS (SELECT 1 FROM public.group_members WHERE group_name = 'B組' AND uid = 'LK002') THEN
    RAISE EXCEPTION 'successful replacement did not preserve the correct groups';
  END IF;
  IF has_function_privilege('anon', 'public.lkc_replace_group_members_v1(text,jsonb,boolean)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.lkc_replace_group_members_v1(text,jsonb,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'untrusted role can execute roster replacement';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.lkc_replace_group_members_v1(text,jsonb,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'server role cannot execute roster replacement';
  END IF;
  PERFORM public.lkc_replace_group_members_v1('A組', '[]'::jsonb, true);
  IF EXISTS (SELECT 1 FROM public.group_members WHERE group_name = 'A組') THEN
    RAISE EXCEPTION 'explicitly confirmed empty roster was not saved';
  END IF;
END
$$;

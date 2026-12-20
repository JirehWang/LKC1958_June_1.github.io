-- Reviewed deployment must integrate this function with server-side group authorization.
-- This script is not a migration and must not be applied to production on its own.
BEGIN;

CREATE OR REPLACE FUNCTION public.lkc_replace_group_members_v1(
  p_group_name text,
  p_members jsonb,
  p_allow_empty boolean DEFAULT false
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  inserted_count integer;
BEGIN
  IF p_group_name IS NULL OR btrim(p_group_name) = ''
     OR p_members IS NULL OR jsonb_typeof(p_members) <> 'array' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid group or roster';
  END IF;
  IF jsonb_array_length(p_members) = 0 AND NOT coalesce(p_allow_empty, false) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Empty roster requires explicit confirmation';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_members) AS entry(item)
    WHERE jsonb_typeof(item) <> 'object' OR coalesce(btrim(item->>'name'), '') = ''
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Every roster member requires a name';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_members) AS entry(item)
    WHERE coalesce(btrim(item->>'uid'), '') <> ''
    GROUP BY upper(btrim(item->>'uid')) HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Duplicate member identifier';
  END IF;

  -- All callers of this function serialize replacement for the same group.
  PERFORM 1 FROM public.groups WHERE name = p_group_name FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Group not found';
  END IF;

  DELETE FROM public.group_members WHERE group_name = p_group_name;
  INSERT INTO public.group_members (group_name, uid, name, role, nickname, sort_order, updated_at)
  SELECT p_group_name, coalesce(btrim(item->>'uid'), ''), btrim(item->>'name'),
         coalesce(nullif(btrim(item->>'role'), ''), '小羊'),
         coalesce(btrim(item->>'nickname'), ''), ordinality, now()
  FROM jsonb_array_elements(p_members) WITH ORDINALITY AS entry(item, ordinality);
  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  RETURN inserted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.lkc_replace_group_members_v1(text, jsonb, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lkc_replace_group_members_v1(text, jsonb, boolean) TO service_role;
COMMIT;

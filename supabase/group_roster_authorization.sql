-- Staged server-only authorization primitives. Not a production migration.
-- Existing public proxy bypasses and public credential columns must be removed
-- in a coordinated rollout before this can be used for real authorization.
BEGIN;

CREATE SCHEMA IF NOT EXISTS lkc_private;
REVOKE ALL ON SCHEMA lkc_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA lkc_private TO service_role;

CREATE TABLE IF NOT EXISTS lkc_private.group_credentials (
  group_name text PRIMARY KEY REFERENCES public.groups(name) ON UPDATE CASCADE ON DELETE CASCADE,
  credential_hash text NOT NULL
);
REVOKE ALL ON TABLE lkc_private.group_credentials FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE lkc_private.group_credentials TO service_role;

CREATE OR REPLACE FUNCTION public.lkc_verify_group_credential_v1(p_group_name text, p_code text)
RETURNS boolean
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT coalesce((
    SELECT coalesce(extensions.crypt(upper(btrim(p_code)), credential_hash) = credential_hash, false)
    FROM lkc_private.group_credentials
    WHERE group_name = p_group_name AND coalesce(btrim(p_code), '') <> ''
  ), false);
$$;

CREATE OR REPLACE FUNCTION public.lkc_replace_group_members_authorized_v1(
  p_group_name text, p_code text, p_members jsonb, p_allow_empty boolean DEFAULT false
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.lkc_verify_group_credential_v1(p_group_name, p_code) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Group authorization failed';
  END IF;
  RETURN public.lkc_replace_group_members_v1(p_group_name, p_members, p_allow_empty);
END;
$$;

REVOKE ALL ON FUNCTION public.lkc_verify_group_credential_v1(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lkc_replace_group_members_authorized_v1(text, text, jsonb, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lkc_verify_group_credential_v1(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.lkc_replace_group_members_authorized_v1(text, text, jsonb, boolean) TO service_role;
COMMIT;

-- Field-level timestamps for church_members so unrelated updates
-- (such as official_members flag synchronization) do not clobber
-- the last modification timestamp used during GAS <-> Supabase sync.

ALTER TABLE public.church_members
  ADD COLUMN IF NOT EXISTS group_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS official_updated_at timestamptz;

COMMENT ON COLUMN public.church_members.group_updated_at IS 'Timestamp when group_name or role was last changed (separate from official_members sync updates).';
COMMENT ON COLUMN public.church_members.official_updated_at IS 'Timestamp when is_official_member or official_category was last changed.';

-- 獨立正式會員名冊 (mirrors Google Sheets '會員名單', 6 大類和會會員)
-- Supports rows without a church_members UID (e.g. CAT_5/CAT_6 未陪餐會員 or unmatched rows).

CREATE TABLE IF NOT EXISTS public.official_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq integer,
  official_member_code text UNIQUE,
  name text NOT NULL UNIQUE,
  category_code text NOT NULL DEFAULT 'CAT_1',
  category_name text NOT NULL DEFAULT '1. 應到會員',
  uid text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'UNMATCHED',
  voting_rights boolean NOT NULL DEFAULT false,
  is_resident boolean NOT NULL DEFAULT false,
  notes text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Upgrade existing tables safely
ALTER TABLE public.official_members
  ADD COLUMN IF NOT EXISTS official_member_code text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'official_members_code_key'
  ) THEN
    ALTER TABLE public.official_members
      ADD CONSTRAINT official_members_code_key UNIQUE (official_member_code);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS official_members_uid_idx
  ON public.official_members (uid)
  WHERE uid <> '';

CREATE INDEX IF NOT EXISTS official_members_category_active_idx
  ON public.official_members (category_code, is_active);

ALTER TABLE public.official_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on official_members" ON public.official_members;
CREATE POLICY "Allow public read on official_members"
  ON public.official_members
  FOR SELECT
  TO anon, authenticated
  USING (true);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.official_members FROM anon, authenticated;
GRANT SELECT ON public.official_members TO anon, authenticated;
GRANT ALL ON public.official_members TO service_role;

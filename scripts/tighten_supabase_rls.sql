-- Tightens RLS across all 21 application tables after lkc-write-proxy is deployed.
-- Reads (SELECT) remain available to anon for public/read-through views;
-- all INSERT, UPDATE, DELETE are revoked from anon and handled via service_role in lkc-write-proxy.

DO $$
DECLARE
  tbl TEXT;
  pol RECORD;
  target_tables TEXT[] := ARRAY[
    'groups',
    'group_members',
    'group_attendance_records',
    'calendar_types',
    'calendar_fields',
    'calendar_events',
    'calendar_event_values',
    'ministry_pages',
    'ministry_fields',
    'ministry_schedules',
    'new_family_cases',
    'attendance_records',
    'church_members',
    'official_members',
    'worship_positions',
    'worship_team_members',
    'worship_schedules',
    'worship_calendar_links',
    'worship_ppt_layouts',
    'sunday_bulletins',
    'sunday_bulletin_reports',
    'sunday_bulletin_praise',
    'sunday_bulletin_praise_titles'
  ];
BEGIN
  FOREACH tbl IN ARRAY target_tables LOOP
    IF to_regclass('public.' || tbl) IS NULL THEN
      CONTINUE;
    END IF;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);

    FOR pol IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public' AND tablename = tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (true)',
      'Allow public read on ' || tbl,
      tbl
    );

    EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.%I FROM anon', tbl);
    EXECUTE format('GRANT SELECT ON public.%I TO anon, authenticated', tbl);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', tbl);
  END LOOP;
END $$;

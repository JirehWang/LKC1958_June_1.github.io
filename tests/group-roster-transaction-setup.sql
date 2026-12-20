CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE TABLE public.groups (name text PRIMARY KEY);
CREATE TABLE public.group_members (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  group_name text NOT NULL,
  uid text,
  name text NOT NULL,
  role text CHECK (role <> 'TEST_FAILURE'),
  nickname text,
  sort_order numeric,
  updated_at timestamptz
);
INSERT INTO public.groups (name) VALUES ('A組'), ('B組');
INSERT INTO public.group_members (group_name, uid, name, role) VALUES
  ('A組', 'LK001', '原有成員', '小羊'), ('B組', 'LK002', '其他組成員', '小羊');

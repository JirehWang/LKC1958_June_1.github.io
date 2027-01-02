-- Run with the installed function against a temporary source. No live attendance rows.
begin;
create temporary table backup_fixture (group_name text, date date, present_uids text[]);
create trigger test_queue after insert or update or delete on backup_fixture
for each row execute function public.enqueue_group_attendance_backup();
do $$
declare
  k text := gen_random_uuid()::text;
  v uuid;
begin
  if has_table_privilege('anon','public.group_attendance_backup_queue','select')
     or has_table_privilege('authenticated','public.group_attendance_backup_queue','update')
     or not has_table_privilege('service_role','public.group_attendance_backup_queue','select') then
    raise exception 'unexpected queue access';
  end if;
  insert into backup_fixture values(k,current_date,'{LK001}');
  select revision into strict v from public.group_attendance_backup_queue where group_name=k and not deleted;
  update backup_fixture set present_uids='{LK002}';
  delete from public.group_attendance_backup_queue where group_name=k and revision=v;
  if not exists(select from public.group_attendance_backup_queue where group_name=k and not deleted)
    then raise exception 'lost concurrent change'; end if;
  delete from backup_fixture;
  if not exists(select from public.group_attendance_backup_queue where group_name=k and deleted)
    then raise exception 'missing delete'; end if;
  insert into backup_fixture values(k,current_date,'{LK003}');
  if (select count(*) from public.group_attendance_backup_queue where group_name=k) <> 1
     or exists(select from public.group_attendance_backup_queue where group_name=k and deleted)
    then raise exception 'recreated record still scheduled for deletion'; end if;
end $$;
select 'passed' as queue_test;
rollback;

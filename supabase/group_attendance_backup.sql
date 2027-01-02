-- Queue only changes made after installation. No roster data or historical replay.
create table public.group_attendance_backup_queue (
  group_name text not null,
  date date not null,
  revision uuid not null default gen_random_uuid(),
  deleted boolean not null,
  attempts integer not null default 0,
  due_at timestamptz not null default (now() + interval '3 minutes'),
  primary key (group_name, date)
);
alter table public.group_attendance_backup_queue enable row level security;
revoke all on public.group_attendance_backup_queue from public, anon, authenticated;
grant select, update, delete on public.group_attendance_backup_queue to service_role;
create index group_backup_due on public.group_attendance_backup_queue (due_at);

create function public.enqueue_group_attendance_backup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    insert into public.group_attendance_backup_queue (group_name,date,deleted)
      values (old.group_name,old.date,true)
      on conflict (group_name,date) do update set
        revision=excluded.revision, deleted=true, attempts=0, due_at=excluded.due_at;
  else
    insert into public.group_attendance_backup_queue (group_name,date,deleted)
      values (new.group_name,new.date,false)
      on conflict (group_name,date) do update set
        revision=excluded.revision, deleted=false, attempts=0, due_at=excluded.due_at;
  end if;
  return null;
end;
$$;
revoke all on function public.enqueue_group_attendance_backup() from public, anon, authenticated;
create trigger queue_group_attendance_backup
after insert or delete or update of present_uids, absent_uids, new_friends
on public.group_attendance_records for each row
execute function public.enqueue_group_attendance_backup();

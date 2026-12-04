alter table public.attendance
  add column if not exists session text;

update public.attendance
set session = 'Morning'
where session is null;

alter table public.attendance
  alter column session set default 'Morning',
  alter column session set not null;

alter table public.attendance
  drop constraint if exists attendance_session_check;

alter table public.attendance
  add constraint attendance_session_check
  check (session in ('Morning', 'Evening'));

do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select c.conname
    from pg_constraint as c
    where c.conrelid = 'public.attendance'::regclass
      and c.contype = 'c'
      and array_length(c.conkey, 1) = 1
      and exists (
        select 1
        from unnest(c.conkey) as key(attnum)
        join pg_attribute as a
          on a.attrelid = c.conrelid
         and a.attnum = key.attnum
        where a.attname = 'status'
      )
      and pg_get_constraintdef(c.oid) ilike '%''P''%'
      and pg_get_constraintdef(c.oid) ilike '%''A''%'
  loop
    execute format(
      'alter table public.attendance drop constraint %I',
      constraint_name
    );
  end loop;
end $$;

alter table public.attendance
  add constraint attendance_status_check
  check (status in ('P', 'A', 'L', 'S', 'H'));

do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select c.conname
    from pg_constraint as c
    where c.conrelid = 'public.attendance'::regclass
      and c.contype = 'u'
      and array_length(c.conkey, 1) = 2
      and (
        select array_agg(a.attname::text order by a.attname::text)
        from unnest(c.conkey) as key(attnum)
        join pg_attribute as a
          on a.attrelid = c.conrelid
         and a.attnum = key.attnum
      ) = array['attendance_date', 'student_id']::text[]
  loop
    execute format(
      'alter table public.attendance drop constraint %I',
      constraint_name
    );
  end loop;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.attendance'::regclass
      and conname = 'attendance_student_date_session_key'
  ) then
    alter table public.attendance
      add constraint attendance_student_date_session_key
      unique (student_id, attendance_date, session);
  end if;
end $$;

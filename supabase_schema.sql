create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default '',
  role text not null default 'staff' check (role in ('admin', 'staff')),
  can_edit boolean not null default false,
  can_view_fees boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  standard text not null,
  father_name text,
  mobile_number text,
  additional_mobile_number text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  attendance_date date not null,
  session text not null default 'Morning' check (session in ('Morning', 'Evening')),
  status text not null check (status in ('P', 'A', 'L', 'S', 'H')),
  marked_by uuid references auth.users (id) on delete set null,
  constraint attendance_student_date_session_key unique (student_id, attendance_date, session)
);

create table public.fees (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  month_year text not null check (month_year ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  status text not null default 'Not Paid' check (status in ('Paid', 'Not Paid')),
  amount_paid numeric not null default 0,
  paid_date date,
  updated_by uuid references auth.users (id) on delete set null,
  unique (student_id, month_year)
);

create or replace function public.has_edit_access()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and (role = 'admin' or can_edit = true)
  );
$$;

create or replace function public.has_admin_access()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

create or replace function public.has_active_profile()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
  );
$$;
grant execute on function public.has_active_profile() to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.attendance enable row level security;
alter table public.fees enable row level security;

create policy "Authenticated users can read profiles"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()) or public.has_admin_access());

create policy "Editors can insert profiles"
  on public.profiles for insert
  to authenticated
  with check (
    public.has_admin_access()
    or (public.has_edit_access() and role = 'staff' and can_edit = false)
  );

create policy "Admins can update profiles"
  on public.profiles for update
  to authenticated
  using (public.has_admin_access())
  with check (public.has_admin_access());

create policy "Authenticated users can read students"
  on public.students for select
  to authenticated
  using (public.has_active_profile());

create policy "Editors can insert students"
  on public.students for insert
  to authenticated
  with check (public.has_edit_access());

create policy "Editors can update students"
  on public.students for update
  to authenticated
  using (public.has_edit_access())
  with check (public.has_edit_access());

create policy "Editors can delete students"
  on public.students for delete
  to authenticated
  using (public.has_edit_access());

create policy "Authenticated users can read attendance"
  on public.attendance for select
  to authenticated
  using (public.has_active_profile());

create policy "Editors can insert attendance"
  on public.attendance for insert
  to authenticated
  with check (public.has_edit_access());

create policy "Editors can update attendance"
  on public.attendance for update
  to authenticated
  using (public.has_edit_access())
  with check (public.has_edit_access());

create policy "Editors can delete attendance"
  on public.attendance for delete
  to authenticated
  using (public.has_edit_access());

create policy "Authenticated users can read fees"
  on public.fees for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where id = (select auth.uid())
        and (role = 'admin' or can_view_fees = true)
    )
  );

create policy "Editors can insert fees"
  on public.fees for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.profiles
      where id = (select auth.uid())
        and (role = 'admin' or (can_edit = true and can_view_fees = true))
    )
  );

create policy "Editors can update fees"
  on public.fees for update
  to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where id = (select auth.uid())
        and (role = 'admin' or (can_edit = true and can_view_fees = true))
    )
  )
  with check (
    exists (
      select 1
      from public.profiles
      where id = (select auth.uid())
        and (role = 'admin' or (can_edit = true and can_view_fees = true))
    )
  );

create policy "Editors can delete fees"
  on public.fees for delete
  to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where id = (select auth.uid())
        and (role = 'admin' or (can_edit = true and can_view_fees = true))
    )
  );

grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant usage on schema public to service_role;
grant select, delete on public.profiles to service_role;
grant select, insert, update, delete on public.students to authenticated;
grant select, insert, update, delete on public.attendance to authenticated;
grant select, insert, update, delete on public.fees to authenticated;

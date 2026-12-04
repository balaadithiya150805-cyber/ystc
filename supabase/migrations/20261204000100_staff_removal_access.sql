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

drop policy if exists "Authenticated users can read profiles" on public.profiles;
create policy "Authenticated users can read profiles"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()) or public.has_admin_access());

drop policy if exists "Editors can delete profiles" on public.profiles;
revoke delete on public.profiles from authenticated;
grant usage on schema public to authenticated, service_role;
grant select on public.profiles to authenticated;
grant select, delete on public.profiles to service_role;

drop policy if exists "Authenticated users can read students" on public.students;
create policy "Authenticated users can read students"
  on public.students for select
  to authenticated
  using (public.has_active_profile());

drop policy if exists "Authenticated users can read attendance" on public.attendance;
create policy "Authenticated users can read attendance"
  on public.attendance for select
  to authenticated
  using (public.has_active_profile());

drop policy if exists "Authenticated users can read fees" on public.fees;
create policy "Authenticated users can read fees"
  on public.fees for select
  to authenticated
  using (public.has_active_profile());

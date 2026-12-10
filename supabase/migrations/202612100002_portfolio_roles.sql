-- Add roles without dropping or rewriting portfolio data. Existing members are
-- promoted to super_admin so their current access remains intact.
alter table public.portfolio_admins
  add column if not exists role text not null default 'super_admin';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'portfolio_admins_role_check'
      and conrelid = 'public.portfolio_admins'::regclass
  ) then
    alter table public.portfolio_admins
      add constraint portfolio_admins_role_check
      check (role in ('super_admin', 'editor', 'content_manager', 'viewer'));
  end if;
end
$$;

create or replace function public.current_portfolio_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.portfolio_admins
  where user_id = (select auth.uid())
  limit 1;
$$;

create or replace function public.has_portfolio_permission(permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.current_portfolio_role() = 'super_admin' then true
    when permission = 'profile' then public.current_portfolio_role() = 'editor'
    when permission = 'content' then public.current_portfolio_role() in ('editor', 'content_manager')
    when permission = 'roles' then false
    when permission = 'view_admin' then public.current_portfolio_role() in ('editor', 'content_manager', 'viewer')
    else false
  end;
$$;

create or replace function public.can_manage_portfolio_media(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case split_part(object_name, '/', 1)
    when 'profile' then public.has_portfolio_permission('profile')
    when 'items' then public.has_portfolio_permission('content')
    else false
  end;
$$;

create or replace function public.is_portfolio_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_portfolio_role() is not null;
$$;

revoke all on function public.current_portfolio_role() from public, anon;
revoke all on function public.has_portfolio_permission(text) from public, anon;
revoke all on function public.can_manage_portfolio_media(text) from public, anon;
revoke all on function public.is_portfolio_admin() from public, anon;
grant execute on function public.current_portfolio_role() to authenticated;
grant execute on function public.has_portfolio_permission(text) to authenticated;
grant execute on function public.can_manage_portfolio_media(text) to authenticated;
grant execute on function public.is_portfolio_admin() to authenticated;

drop policy if exists "Admins manage portfolio profile" on public.profiles;
create policy "Editors manage portfolio profile"
  on public.profiles for all to authenticated
  using (public.has_portfolio_permission('profile'))
  with check (public.has_portfolio_permission('profile'));

drop policy if exists "Admins manage portfolio items" on public.portfolio_items;
create policy "Content roles manage portfolio items"
  on public.portfolio_items for all to authenticated
  using (public.has_portfolio_permission('content'))
  with check (public.has_portfolio_permission('content'));

drop policy if exists "Admins manage portfolio skills" on public.portfolio_skills;
create policy "Content roles manage portfolio skills"
  on public.portfolio_skills for all to authenticated
  using (public.has_portfolio_permission('content'))
  with check (public.has_portfolio_permission('content'));

grant select, insert, update, delete on public.portfolio_admins to authenticated;
drop policy if exists "Super admins manage portfolio roles" on public.portfolio_admins;
create policy "Super admins manage portfolio roles"
  on public.portfolio_admins for all to authenticated
  using (public.has_portfolio_permission('roles'))
  with check (public.has_portfolio_permission('roles'));

drop policy if exists "Portfolio admins manage portfolio media" on storage.objects;
create policy "Portfolio roles manage allowed media"
  on storage.objects for all to authenticated
  using (bucket_id = 'portfolio-media' and public.can_manage_portfolio_media(name))
  with check (bucket_id = 'portfolio-media' and public.can_manage_portfolio_media(name));

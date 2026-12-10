-- Portfolio content is public; every write is restricted to a Supabase Auth user
-- explicitly listed in portfolio_admins. No service-role key is needed by the app.

create table if not exists public.profiles (
  id text primary key check (id = 'main'),
  full_name text not null,
  title text not null default '',
  summary text not null default '',
  email text not null default '',
  phone text not null default '',
  location text not null default '',
  github text not null default '',
  linkedin text not null default '',
  facebook text not null default '',
  instagram text not null default '',
  telegram text not null default '',
  x_handle text not null default '',
  photo_path text,
  photo_url text,
  updated_at timestamptz not null default now()
);

create table if not exists public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  seed_key text unique,
  section text not null check (section ~ '^[a-z][a-z0-9_]{0,49}$'),
  title text not null,
  organization text not null default '',
  date_label text not null default '',
  description text not null default '',
  url text not null default '',
  image_path text,
  image_url text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists portfolio_items_section_order_idx
  on public.portfolio_items(section, sort_order, created_at);

create table if not exists public.portfolio_skills (
  id uuid primary key default gen_random_uuid(),
  label text not null unique,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.portfolio_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

grant usage on schema public to anon, authenticated;

alter table public.profiles enable row level security;
alter table public.portfolio_items enable row level security;
alter table public.portfolio_skills enable row level security;
alter table public.portfolio_admins enable row level security;

create or replace function public.is_portfolio_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.portfolio_admins
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_portfolio_admin() from public, anon;
grant execute on function public.is_portfolio_admin() to authenticated;

grant select on public.profiles, public.portfolio_items, public.portfolio_skills to anon, authenticated;
grant insert, update, delete on public.profiles, public.portfolio_items, public.portfolio_skills to authenticated;
revoke all on public.portfolio_admins from anon, authenticated;

drop policy if exists "Public can read portfolio profile" on public.profiles;
create policy "Public can read portfolio profile"
  on public.profiles for select to anon, authenticated using (true);
drop policy if exists "Admins manage portfolio profile" on public.profiles;
create policy "Admins manage portfolio profile"
  on public.profiles for all to authenticated
  using (public.is_portfolio_admin()) with check (public.is_portfolio_admin());

drop policy if exists "Public can read portfolio items" on public.portfolio_items;
create policy "Public can read portfolio items"
  on public.portfolio_items for select to anon, authenticated using (true);
drop policy if exists "Admins manage portfolio items" on public.portfolio_items;
create policy "Admins manage portfolio items"
  on public.portfolio_items for all to authenticated
  using (public.is_portfolio_admin()) with check (public.is_portfolio_admin());

drop policy if exists "Public can read portfolio skills" on public.portfolio_skills;
create policy "Public can read portfolio skills"
  on public.portfolio_skills for select to anon, authenticated using (true);
drop policy if exists "Admins manage portfolio skills" on public.portfolio_skills;
create policy "Admins manage portfolio skills"
  on public.portfolio_skills for all to authenticated
  using (public.is_portfolio_admin()) with check (public.is_portfolio_admin());

-- Profile and portfolio images are meant to be public. The bucket serves public URLs,
-- while only approved admins can upload, replace, list, or delete its files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-media', 'portfolio-media', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Portfolio admins manage portfolio media" on storage.objects;
create policy "Portfolio admins manage portfolio media"
  on storage.objects for all to authenticated
  using (bucket_id = 'portfolio-media' and public.is_portfolio_admin())
  with check (bucket_id = 'portfolio-media' and public.is_portfolio_admin());

-- After creating the first Supabase Auth user in the Dashboard, grant that user
-- admin rights by running this once with the login email you selected:
-- insert into public.portfolio_admins(user_id)
-- select id from auth.users where email = lower('YOUR_ADMIN_EMAIL@example.com')
-- on conflict (user_id) do nothing;

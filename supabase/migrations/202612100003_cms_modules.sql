-- Add CMS data areas without altering or deleting existing portfolio content.
create table if not exists public.portfolio_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (length(title) between 1 and 240),
  excerpt text not null default '' check (length(excerpt) <= 800),
  body text not null default '',
  cover_path text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  seo_title text not null default '' check (length(seo_title) <= 240),
  seo_description text not null default '' check (length(seo_description) <= 800),
  created_by uuid references auth.users(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists portfolio_posts_publication_idx
  on public.portfolio_posts(status, published_at desc);

create table if not exists public.portfolio_documents (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 240),
  path text not null unique,
  kind text not null default 'resume' check (kind in ('resume', 'certificate', 'other')),
  sort_order integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.portfolio_site_settings (
  id text primary key check (id = 'main'),
  site_title text not null default 'Abu Rahat Helal Sikder | Digital Portfolio',
  meta_description text not null default '',
  canonical_url text not null default '',
  og_image_path text,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  email text not null check (length(email) between 3 and 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  subject text not null default '' check (length(subject) <= 240),
  message text not null check (length(message) between 1 and 8000),
  status text not null default 'new' check (status in ('new', 'read', 'archived')),
  created_at timestamptz not null default now()
);
create index if not exists contact_messages_inbox_idx
  on public.contact_messages(status, created_at desc);

create table if not exists public.portfolio_activity_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  resource text not null,
  resource_id text,
  created_at timestamptz not null default now()
);
create index if not exists portfolio_activity_logs_created_idx
  on public.portfolio_activity_logs(created_at desc);

alter table public.portfolio_posts enable row level security;
alter table public.portfolio_documents enable row level security;
alter table public.portfolio_site_settings enable row level security;
alter table public.contact_messages enable row level security;
alter table public.portfolio_activity_logs enable row level security;

grant select on public.portfolio_posts, public.portfolio_documents, public.portfolio_site_settings to anon, authenticated;
grant insert, update, delete on public.portfolio_posts, public.portfolio_documents, public.portfolio_site_settings to authenticated;
grant insert on public.contact_messages to anon, authenticated;
grant select, update, delete on public.contact_messages to authenticated;
grant select on public.portfolio_activity_logs to authenticated;

drop policy if exists "Public can read published posts" on public.portfolio_posts;
create policy "Public can read published posts"
  on public.portfolio_posts for select to anon, authenticated using (status = 'published');
drop policy if exists "Content roles manage posts" on public.portfolio_posts;
create policy "Content roles manage posts"
  on public.portfolio_posts for all to authenticated
  using (public.has_portfolio_permission('content'))
  with check (public.has_portfolio_permission('content'));

drop policy if exists "Public can read portfolio documents" on public.portfolio_documents;
create policy "Public can read portfolio documents"
  on public.portfolio_documents for select to anon, authenticated using (true);
drop policy if exists "Content roles manage portfolio documents" on public.portfolio_documents;
create policy "Content roles manage portfolio documents"
  on public.portfolio_documents for all to authenticated
  using (public.has_portfolio_permission('content'))
  with check (public.has_portfolio_permission('content'));

drop policy if exists "Public can read portfolio site settings" on public.portfolio_site_settings;
create policy "Public can read portfolio site settings"
  on public.portfolio_site_settings for select to anon, authenticated using (true);
drop policy if exists "Super admins manage portfolio site settings" on public.portfolio_site_settings;
create policy "Super admins manage portfolio site settings"
  on public.portfolio_site_settings for all to authenticated
  using (public.has_portfolio_permission('settings'))
  with check (public.has_portfolio_permission('settings'));

drop policy if exists "Public can submit contact messages" on public.contact_messages;
create policy "Public can submit contact messages"
  on public.contact_messages for insert to anon, authenticated with check (status = 'new');
drop policy if exists "Editors manage contact messages" on public.contact_messages;
create policy "Editors manage contact messages"
  on public.contact_messages for select to authenticated
  using (public.has_portfolio_permission('messages'));
drop policy if exists "Editors update contact message status" on public.contact_messages;
create policy "Editors update contact message status"
  on public.contact_messages for update to authenticated
  using (public.has_portfolio_permission('messages'))
  with check (public.has_portfolio_permission('messages'));
drop policy if exists "Super admins delete contact messages" on public.contact_messages;
create policy "Super admins delete contact messages"
  on public.contact_messages for delete to authenticated
  using (public.has_portfolio_permission('settings'));

drop policy if exists "Super admins read portfolio activity" on public.portfolio_activity_logs;
create policy "Super admins read portfolio activity"
  on public.portfolio_activity_logs for select to authenticated
  using (public.has_portfolio_permission('settings'));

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
    when permission = 'messages' then public.current_portfolio_role() = 'editor'
    when permission in ('roles', 'settings') then false
    when permission = 'view_admin' then public.current_portfolio_role() in ('editor', 'content_manager', 'viewer')
    else false
  end;
$$;
grant execute on function public.has_portfolio_permission(text) to authenticated;

create or replace function public.log_portfolio_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected_id text;
  affected_title text;
begin
  if tg_table_name = 'portfolio_admins' then
    if tg_op = 'DELETE' then affected_id := old.user_id::text;
    else affected_id := new.user_id::text;
    end if;
  elsif tg_op = 'DELETE' then
    affected_id := old.id::text;
    if tg_table_name in ('portfolio_items', 'portfolio_posts') then affected_title := old.title; end if;
  else
    affected_id := new.id::text;
    if tg_table_name in ('portfolio_items', 'portfolio_posts') then affected_title := new.title; end if;
  end if;

  insert into public.portfolio_activity_logs(actor_id, action, resource, resource_id)
  values ((select auth.uid()), lower(tg_op), tg_table_name, coalesce(affected_title, affected_id));
  return null;
end;
$$;
revoke all on function public.log_portfolio_change() from public, anon, authenticated;

drop trigger if exists log_profile_changes on public.profiles;
create trigger log_profile_changes after insert or update or delete on public.profiles
  for each row execute function public.log_portfolio_change();
drop trigger if exists log_item_changes on public.portfolio_items;
create trigger log_item_changes after insert or update or delete on public.portfolio_items
  for each row execute function public.log_portfolio_change();
drop trigger if exists log_skill_changes on public.portfolio_skills;
create trigger log_skill_changes after insert or update or delete on public.portfolio_skills
  for each row execute function public.log_portfolio_change();
drop trigger if exists log_post_changes on public.portfolio_posts;
create trigger log_post_changes after insert or update or delete on public.portfolio_posts
  for each row execute function public.log_portfolio_change();
drop trigger if exists log_document_changes on public.portfolio_documents;
create trigger log_document_changes after insert or update or delete on public.portfolio_documents
  for each row execute function public.log_portfolio_change();
drop trigger if exists log_settings_changes on public.portfolio_site_settings;
create trigger log_settings_changes after insert or update or delete on public.portfolio_site_settings
  for each row execute function public.log_portfolio_change();
drop trigger if exists log_contact_message_changes on public.contact_messages;
create trigger log_contact_message_changes after insert or update or delete on public.contact_messages
  for each row execute function public.log_portfolio_change();
drop trigger if exists log_role_changes on public.portfolio_admins;
create trigger log_role_changes after insert or update or delete on public.portfolio_admins
  for each row execute function public.log_portfolio_change();

create or replace function public.update_portfolio_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.update_portfolio_updated_at() from public, anon, authenticated;
drop trigger if exists portfolio_posts_updated_at on public.portfolio_posts;
create trigger portfolio_posts_updated_at before update on public.portfolio_posts
  for each row execute function public.update_portfolio_updated_at();
drop trigger if exists portfolio_site_settings_updated_at on public.portfolio_site_settings;
create trigger portfolio_site_settings_updated_at before update on public.portfolio_site_settings
  for each row execute function public.update_portfolio_updated_at();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-documents', 'portfolio-documents', true, 20971520, array['application/pdf'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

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
    when 'documents' then public.has_portfolio_permission('content')
    else false
  end;
$$;
grant execute on function public.can_manage_portfolio_media(text) to authenticated;

drop policy if exists "Content roles manage portfolio documents storage" on storage.objects;
create policy "Content roles manage portfolio documents storage"
  on storage.objects for all to authenticated
  using (bucket_id = 'portfolio-documents' and public.can_manage_portfolio_media(name))
  with check (bucket_id = 'portfolio-documents' and public.can_manage_portfolio_media(name));

create or replace function public.prevent_last_super_admin_removal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  remaining integer;
begin
  perform pg_advisory_xact_lock(73184519);
  if tg_op = 'INSERT' then return new; end if;
  if old.role <> 'super_admin' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if tg_op = 'UPDATE' and new.role = 'super_admin' then return new; end if;
  select count(*) into remaining from public.portfolio_admins where role = 'super_admin';
  if remaining <= 1 then
    raise exception 'At least one super admin must remain.';
  end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;
revoke all on function public.prevent_last_super_admin_removal() from public, anon, authenticated;
drop trigger if exists protect_last_super_admin on public.portfolio_admins;
create trigger protect_last_super_admin before insert or update or delete on public.portfolio_admins
  for each row execute function public.prevent_last_super_admin_removal();

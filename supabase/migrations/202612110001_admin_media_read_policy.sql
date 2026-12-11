-- Existing role-specific ALL policies continue to control all writes.
-- This additional SELECT policy lets allowlisted admins, including Viewers,
-- browse the public portfolio assets in the read-only Media Library.
drop policy if exists "Portfolio admins can browse public media" on storage.objects;
create policy "Portfolio admins can browse public media"
  on storage.objects for select to authenticated
  using (
    bucket_id in ('portfolio-media', 'portfolio-documents')
    and public.is_portfolio_admin()
  );

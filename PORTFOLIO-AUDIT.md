# Portfolio Website Audit — Initial Report

**Date:** 11 December 2026  
**Scope:** Read-only source/configuration/migration review before remediation. No GitHub push, Vercel deployment, Supabase login, or production database write was performed.

## Executive summary

The project is a compact Next.js App Router portfolio with server-rendered public routes, Supabase Auth using the SSR cookie client, and role checks in both Server Actions and PostgreSQL RLS. The source does not use a service-role key. Existing portfolio tables and records are handled additively in the migrations. The installed dependencies are limited to Next.js, React, Supabase, TypeScript and ESLint.

The main verified data-integrity concern is image cleanup: deleting an entry can delete its image even when another CMS record still references that image. The media deletion guard also fails to handle multiple references and does not fail closed on reference-query errors. Other material gaps include non-transactional restore, public contact-form rate limiting, Viewer media listing, missing crawler files, and dialog focus handling.

## Findings

| ID | Severity | Issue and impact | Affected files | Recommended fix |
| --- | --- | --- | --- | --- |
| AUD-01 | High | Deleting a portfolio item deletes its Storage object immediately, without checking whether a blog post or another item still references the same path. Reused cover media can become broken. | `app/admin/mutations.ts` | Leave file cleanup to the guarded Media Library, or delete only after a reliable all-reference check. |
| AUD-02 | High | Media deletion checks references with `maybeSingle()` but a path may be used by multiple items/posts; that produces an error with no row data. Query errors are not checked, so a referenced image can be deleted. | `app/admin/cms-actions.ts` | Check all query errors and use a bounded existence query; refuse deletion unless every reference check succeeds. |
| AUD-03 | Medium | The Viewer role can open the Media Library in the UI, but Storage list access is restricted to profile/content write permissions. The Viewer can therefore see an empty media list despite read-only CMS access. | `src/lib/cms-data.ts`, `supabase/migrations/202612100002_portfolio_roles.sql` | Add a narrowly scoped read-only Storage SELECT policy for allowlisted admins; preserve existing write checks. |
| AUD-04 | Medium | The public contact form has validation and a honeypot but no server-side rate limit. Automated submissions can consume database/storage resources and fill the inbox. | `app/contact-actions.ts`, `supabase/migrations/202612100003_cms_modules.sql` | Add a shared server-side rate limit or a verified challenge before public launch. |
| AUD-05 | Medium | Backup restore upserts tables sequentially. If a later table fails, earlier tables remain changed; it is not an atomic restore. | `app/admin/cms-actions.ts` | Move restore to a transaction-backed database function, or explicitly preview and report partial progress. |
| AUD-06 | Medium | No `app/robots.ts` or `app/sitemap.ts` exists. Search engines lack an explicit crawl policy and route index. | `app/` | Add generated robots and sitemap metadata with the configured production origin. |
| AUD-07 | Medium | The portfolio preview uses `role="dialog"`/`aria-modal` and Escape handling, but focus is not moved into the dialog, contained while open, or restored to the trigger. Keyboard and screen-reader navigation can escape behind it. | `src/components/portfolio-home.tsx` | Add focus capture, initial focus, a Tab loop, and focus restoration. |
| AUD-08 | Low | Admin data availability is determined by blog/documents/settings queries only; failures in inbox, member, activity, or Storage queries are silently represented as empty results. | `src/lib/cms-data.ts` | Surface section-specific loading/error states and distinguish empty results from failed reads. |
| AUD-09 | Low | Failed profile/item saves after successful uploads can leave unused files. Some post-delete Storage errors are ignored. | `src/components/admin-editor.tsx`, `app/admin/mutations.ts`, `app/admin/cms-actions.ts` | Clean up newly uploaded files on failed writes and report failed cleanup. |
| AUD-10 | Informational | The repository has no automated browser-test script. The local browser currently reports `ERR_CONNECTION_REFUSED`; responsive checks at requested widths and end-to-end admin/contact journeys have not been verified. | `package.json`, browser/runtime | Use an isolated no-credentials local copy for visual checks; add browser automation only where it can be maintained. |
| AUD-11 | Informational | The dependency audit could not reach `registry.npmjs.org` (`ENOTFOUND`), so current vulnerability status is unknown. | `package.json`, `package-lock.json` | Re-run `npm audit` when registry access is available. |
| AUD-12 | Medium | The root layout sets the CMS canonical URL as inherited metadata. Blog, resume, and article routes can inherit the homepage canonical URL, incorrectly consolidating distinct pages in search results. | `app/layout.tsx`, public route metadata | Override each public subroute with its own canonical URL; keep the CMS canonical setting for the homepage. |
| AUD-13 | Low | Published dates use locale/time-zone defaults during server and browser rendering. Different server/browser locale or timezone can produce hydration text mismatches or off-by-one-day dates. | `app/blog/page.tsx`, `app/blog/[slug]/page.tsx`, `src/components/admin-cms.tsx` | Use one fixed locale and timezone for date formatting. |

## Security checks that passed by source review

- `.env.local` and other environment files are ignored by Git; only the placeholder `.env.example` is tracked.
- A credential-pattern scan of the committed Git history found no matching credential-like strings. The scan reported paths only and did not print values.
- Admin pages and Server Actions validate Supabase claims and the current database role. Mutations also rely on RLS, and role-specific permissions are checked in SQL.
- Draft posts are filtered by the public query and by the public RLS policy. Contact message reads/updates/deletes are restricted by RLS and role checks.
- SQL `SECURITY DEFINER` helpers set an empty `search_path` and use qualified object names.
- File upload limits are enforced by both client checks and Storage bucket limits; public buckets are intended for portfolio images/public PDFs.
- No `dangerouslySetInnerHTML` use was found; blog bodies render as React text.

## Not verified in this initial source audit

The Supabase project and Vercel deployment were not accessed. Migration application state, live RLS behavior, Auth redirect configuration, cross-device persistence, production error logs, and actual upload/download journeys remain unverified. The full responsive viewport matrix and accessibility keyboard journeys are also pending. No production data was changed.

## Remediation and final verification

### Implemented in this checkout

- **AUD-01:** Portfolio item deletion now keeps its media file in the library, so another record's reference is not broken.
- **AUD-02:** Media removal now detects multiple references and fails closed if a reference check returns an error.
- **AUD-03:** Added `supabase/migrations/202612110001_admin_media_read_policy.sql` with read-only Storage listing for allowlisted admins. This migration has **not** been run against Supabase; Viewer media listing will remain unavailable until it is applied after the earlier migrations.
- **AUD-06:** Added generated `robots.txt` and dynamic `sitemap.xml` for public routes and published blog posts; `/admin` is disallowed and carries `noindex` metadata.
- **AUD-07:** Preview dialog moves focus inside, traps Tab navigation, and restores focus after close.
- **AUD-12:** Blog, blog article, and resume routes now declare their own canonical URLs while the site setting remains the homepage canonical.
- **AUD-13:** Public and admin date labels use a fixed `en-GB`/UTC formatter to prevent timezone-dependent server/client text differences.

### Checks run

- `npm run typecheck` — passed.
- `npm run lint` — passed.
- `npm run build` — passed in an isolated copy with local environment files excluded; routes include `/robots.txt` and `/sitemap.xml`.
- `git diff --check` — passed.
- `npm audit --omit=dev` — could not complete because the environment could not resolve `registry.npmjs.org` (`ENOTFOUND`). No vulnerability count is claimed.
- Local browser QA was attempted, but the browser could not connect to the isolated local preview. The requested viewport matrix and public/admin end-to-end journeys remain untested.

### Remaining items

- **AUD-04:** Add server-side contact form rate limiting before public launch.
- **AUD-05:** Make backup restore transactional or provide explicit partial-restore reporting.
- **AUD-08:** Surface section-specific CMS read failures instead of silently rendering empty lists.
- **AUD-09:** Improve cleanup/error reporting for failed uploads and Storage deletes.
- **AUD-10:** Add and run maintained browser tests, including 320–1920px responsive checks and important admin/public journeys.
- **AUD-11:** Re-run dependency audit when registry access is available.
- **AUD-03 deployment:** Apply the new read-only media policy migration to Supabase and verify with a Viewer account.

No GitHub push, Vercel deployment, credential change, or production database operation was performed.

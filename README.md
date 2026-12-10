# Abu Rahat Helal Sikder — portfolio

The portfolio is a Next.js app. Public content can be read without a Supabase account. Admin access uses Supabase Auth and an explicit admin allowlist. Portfolio edits and uploaded images are stored in Supabase so authorized edits are shared across devices.

## Run locally

1. Install Node.js 20.9 or newer.
2. Run `npm install` then copy `.env.example` to `.env.local`. Set `PORTFOLIO_SITE_URL` to the production origin in the deployment environment.
3. Create a Supabase project and fill `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local`.
4. In Supabase SQL Editor, run every SQL migration in `supabase/migrations` in filename order.
5. In Supabase Authentication, create the admin user you will use to sign in. Disable public sign-ups.
6. Run the commented admin membership SQL at the end of the migration, replacing the email with your admin email.
7. Run `npm run dev` and open the printed development URL. Sign in at `/admin/login` and choose “Import original portfolio content” once.

Never put a Supabase service-role/secret key in a `NEXT_PUBLIC_` variable or in this app. The app uses only the publishable key; row-level security and the `portfolio_admins` table authorize writes. The Storage bucket serves portfolio photos publicly, so upload only images intended for the public website. Admin image uploads are limited by the bucket to image formats and 5 MB.

## Deploy

Import this project into Vercel, set the same two public Supabase environment variables for the deployment environments, and deploy. Create the Auth admin account and allowlist membership in Supabase before using `/admin/login`. Vercel deploys the Next.js app; Supabase remains the database, authentication provider, and image storage.

## Existing site migration

The original bundled profile, skills, and entries are included as seed content and can be copied to Supabase from the admin screen. Changes that only existed in the old browser's `localStorage` are not available to the new app; export them from the old site's Backup & Restore screen first if you need those particular changes. The old standalone `index.html` admin used credentials in client-side JavaScript and localStorage. It has been removed from this project. If that site was ever published, change the old password and do not reuse it.
"# abu-rahat-portfolio" 

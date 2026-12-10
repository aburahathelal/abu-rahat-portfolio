import Link from "next/link";
import { signIn } from "../actions";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const errorMessages: Record<string, string> = {
  invalid: "Email or password was not accepted.",
  "not-admin": "This account is not on the portfolio admin allowlist.",
  database: "Admin access could not be checked. Apply the Supabase migration first.",
};

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const configured = isSupabaseConfigured();

  return (
    <main className="auth-page">
      <div className="auth-card">
        <Link className="brand" href="/">ARH<span>.</span></Link>
        <p className="eyebrow">Portfolio management</p>
        <h1>Admin sign in</h1>
        <p className="muted">Sign in with the admin account created in Supabase Auth.</p>
        {!configured ? (
          <div className="notice" role="status">
            Add the Supabase URL and publishable key to <code>.env.local</code>, then apply the database migration.
          </div>
        ) : (
          <form action={signIn} className="stack-form">
            <label>Email<input name="email" type="email" autoComplete="username" required /></label>
            <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
            {error && <p className="form-error" role="alert">{errorMessages[error] ?? "Sign in could not be completed."}</p>}
            <button className="button primary" type="submit">Sign in</button>
          </form>
        )}
        <Link className="text-link" href="/">Back to portfolio</Link>
      </div>
    </main>
  );
}

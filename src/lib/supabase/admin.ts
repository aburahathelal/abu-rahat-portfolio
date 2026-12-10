import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "./config";
import { createServerSupabaseClient } from "./server";

export type AdminStatus = "unconfigured" | "signed-out" | "not-admin" | "ready" | "database-error";

export async function getAdminStatus(): Promise<AdminStatus> {
  if (!isSupabaseConfigured()) return "unconfigured";
  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims?.sub) return "signed-out";
    const { data: isAdmin, error: adminError } = await supabase.rpc("is_portfolio_admin");
    if (adminError) return "database-error";
    return isAdmin === true ? "ready" : "not-admin";
  } catch {
    return "database-error";
  }
}

export async function requirePortfolioAdmin() {
  const status = await getAdminStatus();
  if (status === "unconfigured") redirect("/admin/login?error=setup");
  if (status === "signed-out") redirect("/admin/login");
  if (status === "not-admin") redirect("/admin/login?error=not-admin");
  if (status === "database-error") redirect("/admin/login?error=database");
  return createServerSupabaseClient();
}

import Link from "next/link";
import { redirect } from "next/navigation";
import AdminEditor from "@/components/admin-editor";
import { getCmsAdminData } from "@/lib/cms-data";
import { getPortfolioData } from "@/lib/portfolio-data";
import { getAdminStatus, getPortfolioRole } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const status = await getAdminStatus();
  if (status === "signed-out") redirect("/admin/login");
  if (status === "not-admin") redirect("/admin/login?error=not-admin");
  if (status === "unconfigured") {
    return <SetupNotice title="Connect Supabase to enable admin editing" />;
  }
  if (status === "database-error") {
    return <SetupNotice title="Apply the Supabase migration before signing in" />;
  }
  const role = await getPortfolioRole();
  if (!role) return <SetupNotice title="Apply the portfolio roles migration first" />;

  const [result, cmsData] = await Promise.all([getPortfolioData(), getCmsAdminData(role)]);
  if (result.readError) return <SetupNotice title="The portfolio tables are not ready yet" />;
  return <AdminEditor initialData={result.data} needsImport={result.needsImport} role={role} cmsData={cmsData} />;
}

function SetupNotice({ title }: { title: string }) {
  return (
    <main className="setup-page">
      <div className="setup-card">
        <p className="eyebrow">Supabase setup</p>
        <h1>{title}</h1>
        <p>Follow the setup steps in the project README, then return to the admin panel.</p>
        <Link className="button" href="/">View portfolio</Link>
      </div>
    </main>
  );
}

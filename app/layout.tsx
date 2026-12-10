import type { Metadata, Viewport } from "next";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import "./globals.css";

const configuredSiteUrl = process.env.PORTFOLIO_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
const siteUrl = (() => { try { return new URL(configuredSiteUrl); } catch { return new URL("http://localhost:3000"); } })();

export async function generateMetadata(): Promise<Metadata> {
  const fallbackTitle = "Abu Rahat Helal Sikder | Digital Portfolio";
  const fallbackDescription = "Explore the software, design, leadership, and research portfolio of Abu Rahat Helal Sikder.";
  let title = fallbackTitle;
  let description = fallbackDescription;
  let canonical = "";
  let image = "/profile-logo.jpeg";
  if (SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY) {
    try {
      const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data } = await supabase.from("portfolio_site_settings").select("site_title,meta_description,canonical_url,og_image_path").eq("id", "main").maybeSingle();
      if (data) {
        title = data.site_title || fallbackTitle;
        description = data.meta_description || fallbackDescription;
        canonical = data.canonical_url || "";
        if (data.og_image_path) image = supabase.storage.from("portfolio-media").getPublicUrl(data.og_image_path).data.publicUrl;
      }
    } catch {
      // Keep the default metadata when Supabase is unavailable.
    }
  }
  return {
    metadataBase: siteUrl,
    title: { default: title, template: "%s | Abu Rahat Helal Sikder" },
    description,
    alternates: canonical ? { canonical } : undefined,
    openGraph: { type: "website", title, description, images: [{ url: image, width: 1600, height: 1800, alt: "Abu Rahat Helal Sikder" }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export const viewport: Viewport = {
  themeColor: "#f5f3ee",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

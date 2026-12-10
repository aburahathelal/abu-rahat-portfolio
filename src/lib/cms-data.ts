import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { PortfolioRole } from "@/lib/types";
import type { CmsActivity, CmsAdminData, CmsDocument, CmsMedia, CmsMessage, CmsPost } from "@/lib/cms-types";

export async function getCmsAdminData(role: PortfolioRole): Promise<CmsAdminData> {
  const supabase = await createServerSupabaseClient();
  const [postResult, documentResult, settingsResult] = await Promise.all([
    supabase.from("portfolio_posts").select("*").order("updated_at", { ascending: false }),
    supabase.from("portfolio_documents").select("*").order("sort_order").order("created_at", { ascending: false }),
    supabase.from("portfolio_site_settings").select("*").eq("id", "main").maybeSingle(),
  ]);
  const available = !postResult.error && !documentResult.error && !settingsResult.error;

  const messagesResult = role === "super_admin" || role === "editor"
    ? await supabase.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(200)
    : { data: null, error: null };
  const membersResult = role === "super_admin"
    ? await supabase.from("portfolio_admins").select("user_id,role").order("created_at")
    : { data: null, error: null };
  const activityResult = role === "super_admin"
    ? await supabase.from("portfolio_activity_logs").select("*").order("created_at", { ascending: false }).limit(100)
    : { data: null, error: null };
  const imageFolders = await Promise.all(["profile", "items"].map((folder) =>
    supabase.storage.from("portfolio-media").list(folder, { limit: 100, sortBy: { column: "created_at", order: "desc" } }),
  ));
  const documentFolder = await supabase.storage.from("portfolio-documents").list("documents", { limit: 100, sortBy: { column: "created_at", order: "desc" } });

  const posts: CmsPost[] = (postResult.data ?? []).map((row) => ({
    id: row.id, slug: row.slug, title: row.title, excerpt: row.excerpt, body: row.body, coverPath: row.cover_path,
    status: row.status, seoTitle: row.seo_title, seoDescription: row.seo_description, publishedAt: row.published_at,
  }));
  const documents: CmsDocument[] = (documentResult.data ?? []).map((row) => ({
    id: row.id, name: row.name, path: row.path, kind: row.kind,
    url: supabase.storage.from("portfolio-documents").getPublicUrl(row.path).data.publicUrl,
  }));
  const media: CmsMedia[] = [];
  for (const [index, result] of imageFolders.entries()) {
    const folder = index === 0 ? "profile" : "items";
    for (const file of result.data ?? []) {
      const path = folder + "/" + file.name;
      media.push({ path, name: file.name, bucket: "portfolio-media", contentType: file.metadata?.mimetype ?? null, createdAt: file.created_at ?? null, url: supabase.storage.from("portfolio-media").getPublicUrl(path).data.publicUrl });
    }
  }
  for (const file of documentFolder.data ?? []) {
    const path = "documents/" + file.name;
    media.push({ path, name: file.name, bucket: "portfolio-documents", contentType: file.metadata?.mimetype ?? null, createdAt: file.created_at ?? null, url: supabase.storage.from("portfolio-documents").getPublicUrl(path).data.publicUrl });
  }
  const settings = settingsResult.data;
  return {
    available,
    posts,
    documents,
    settings: settings ? { siteTitle: settings.site_title, metaDescription: settings.meta_description, canonicalUrl: settings.canonical_url, ogImagePath: settings.og_image_path } : { siteTitle: "Abu Rahat Helal Sikder | Digital Portfolio", metaDescription: "", canonicalUrl: "", ogImagePath: null },
    messages: ((messagesResult.data ?? []) as Array<Record<string, string>>).map((row) => ({ id: row.id, name: row.name, email: row.email, subject: row.subject, message: row.message, status: row.status as CmsMessage["status"], createdAt: row.created_at })),
    members: ((membersResult.data ?? []) as Array<Record<string, string>>).map((row) => ({ userId: row.user_id, role: row.role })),
    activity: ((activityResult.data ?? []) as Array<Record<string, unknown>>).map((row) => ({ id: Number(row.id), actorId: row.actor_id as string | null, action: String(row.action), resource: String(row.resource), resourceId: row.resource_id as string | null, createdAt: String(row.created_at) })) as CmsActivity[],
    media,
  };
}

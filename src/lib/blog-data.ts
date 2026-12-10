import { createClient } from "@supabase/supabase-js";
import { MEDIA_BUCKET, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import type { CmsPost } from "@/lib/cms-types";

function publicClient() {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

function toPost(row: Record<string, string | null>): CmsPost {
  return {
    id: row.id || "", slug: row.slug || "", title: row.title || "", excerpt: row.excerpt || "",
    body: row.body || "", coverPath: row.cover_path || null, status: row.status === "published" ? "published" : "draft",
    seoTitle: row.seo_title || "", seoDescription: row.seo_description || "", publishedAt: row.published_at || null,
  };
}

export async function getPublishedPosts() {
  const supabase = publicClient();
  if (!supabase) return [];
  const { data, error } = await supabase.from("portfolio_posts").select("*").eq("status", "published").order("published_at", { ascending: false });
  if (error || !data) return [];
  return data.map((row) => toPost(row));
}

export async function getPublishedPost(slug: string) {
  const supabase = publicClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("portfolio_posts").select("*").eq("slug", slug).eq("status", "published").maybeSingle();
  if (error || !data) return null;
  return toPost(data);
}

export function getBlogCoverUrl(path: string | null) {
  const supabase = publicClient();
  return path && supabase ? supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl : null;
}

"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { CmsPost, CmsSetting } from "@/lib/cms-types";
import type { PortfolioRole } from "@/lib/types";

const CONTENT_ROLES: PortfolioRole[] = ["super_admin", "editor", "content_manager"];

async function requireRole(roles: readonly PortfolioRole[]) {
  const supabase = await createServerSupabaseClient();
  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claims?.claims?.sub) throw new Error("Sign in is required.");
  const { data: role, error } = await supabase.rpc("current_portfolio_role");
  if (error || !role || !roles.includes(role as PortfolioRole)) throw new Error("Your account does not have permission for this change.");
  return supabase;
}

function cleanText(value: unknown, max: number, required = false) {
  if (typeof value !== "string") throw new Error("Please enter valid text.");
  const result = value.trim();
  if (required && !result) throw new Error("A required field is missing.");
  if (result.length > max) throw new Error("One of the fields is too long.");
  return result;
}

function refreshCms() {
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/blog");
}

export async function saveCmsPost(post: CmsPost) {
  const supabase = await requireRole(CONTENT_ROLES);
  const title = cleanText(post?.title, 240, true);
  const slug = cleanText(post?.slug, 180, true).toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("Use a URL-friendly slug with lowercase letters, numbers and hyphens.");
  const status = post.status === "published" ? "published" : "draft";
  const values = {
    slug, title, excerpt: cleanText(post.excerpt, 800), body: cleanText(post.body, 50000),
    cover_path: post.coverPath ? cleanText(post.coverPath, 400) : null,
    status, seo_title: cleanText(post.seoTitle, 240), seo_description: cleanText(post.seoDescription, 800),
    published_at: status === "published" ? post.publishedAt || new Date().toISOString() : null,
  };
  const result = post.id
    ? await supabase.from("portfolio_posts").update(values).eq("id", post.id).select("id").single()
    : await supabase.from("portfolio_posts").insert(values).select("id").single();
  if (result.error || !result.data) throw new Error("Could not save this blog post. Check that its slug is unique.");
  refreshCms();
  return result.data.id as string;
}

export async function deleteCmsPost(id: string) {
  const supabase = await requireRole(CONTENT_ROLES);
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid blog post.");
  const { error } = await supabase.from("portfolio_posts").delete().eq("id", id);
  if (error) throw new Error("Could not delete this blog post.");
  refreshCms();
}

export async function createCmsDocument(input: { name: string; path: string; kind: string }) {
  const supabase = await requireRole(CONTENT_ROLES);
  const name = cleanText(input?.name, 240, true);
  const path = cleanText(input?.path, 400, true);
  const kind = ["resume", "certificate", "other"].includes(input?.kind) ? input.kind : "other";
  if (!path.startsWith("documents/") || !/\.pdf$/i.test(path)) throw new Error("Only PDF files in the documents folder can be added.");
  const { data, error } = await supabase.from("portfolio_documents").insert({ name, path, kind }).select("id").single();
  if (error || !data) throw new Error("Could not add this PDF. It may already be in the library.");
  refreshCms();
  return data.id as string;
}

export async function deleteCmsDocument(id: string) {
  const supabase = await requireRole(CONTENT_ROLES);
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid document.");
  const { data, error: readError } = await supabase.from("portfolio_documents").select("path").eq("id", id).single();
  if (readError || !data) throw new Error("This document could not be found.");
  const { error } = await supabase.from("portfolio_documents").delete().eq("id", id);
  if (error) throw new Error("Could not remove this document.");
  await supabase.storage.from("portfolio-documents").remove([data.path]);
  refreshCms();
}

export async function deleteCmsImage(pathValue: string) {
  const path = cleanText(pathValue, 400, true);
  const isProfileImage = path.startsWith("profile/");
  const supabase = await requireRole(isProfileImage ? ["super_admin", "editor"] : CONTENT_ROLES);
  if (!isProfileImage && !path.startsWith("items/")) throw new Error("Invalid media path.");
  const [profile, item, post, settings] = await Promise.all([
    supabase.from("profiles").select("id").eq("photo_path", path).limit(1).maybeSingle(),
    supabase.from("portfolio_items").select("id").eq("image_path", path).limit(1).maybeSingle(),
    supabase.from("portfolio_posts").select("id").eq("cover_path", path).limit(1).maybeSingle(),
    supabase.from("portfolio_site_settings").select("id").eq("og_image_path", path).limit(1).maybeSingle(),
  ]);
  if ([profile, item, post, settings].some((result) => result.error)) {
    throw new Error("Could not verify whether this image is still in use. It was not deleted.");
  }
  if (profile.data || item.data || post.data || settings.data) throw new Error("This image is in use. Remove its reference before deleting it.");
  const { error } = await supabase.storage.from("portfolio-media").remove([path]);
  if (error) throw new Error("Could not delete this media file.");
  refreshCms();
}

export async function updateCmsSettings(settings: CmsSetting) {
  const supabase = await requireRole(["super_admin"]);
  const title = cleanText(settings?.siteTitle, 240, true);
  const description = cleanText(settings?.metaDescription, 800);
  const canonicalUrl = cleanText(settings?.canonicalUrl, 1000);
  if (canonicalUrl) {
    try { if (new URL(canonicalUrl).protocol !== "https:") throw new Error(); }
    catch { throw new Error("The canonical URL must be a valid HTTPS address."); }
  }
  const { error } = await supabase.from("portfolio_site_settings").upsert({
    id: "main", site_title: title, meta_description: description, canonical_url: canonicalUrl,
    og_image_path: settings.ogImagePath,
    updated_by: (await supabase.auth.getClaims()).data?.claims?.sub,
  }, { onConflict: "id" });
  if (error) throw new Error("Could not save website settings.");
  refreshCms();
}

export async function changePortfolioMember(input: { userId: string; role: string; operation: "grant" | "change" | "revoke" }) {
  const supabase = await requireRole(["super_admin"]);
  const userId = cleanText(input?.userId, 36, true);
  if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new Error("Enter the user's Supabase Auth UUID.");
  if (!["grant", "change", "revoke"].includes(input.operation)) throw new Error("Choose a valid access operation.");
  const roles = ["super_admin", "editor", "content_manager", "viewer"];
  if (input.operation !== "revoke" && !roles.includes(input.role)) throw new Error("Choose a valid admin role.");
  if (input.operation === "grant") {
    const { error } = await supabase.from("portfolio_admins").insert({ user_id: userId, role: input.role });
    if (error) throw new Error("Could not grant access. Confirm the Auth user exists and is not already listed.");
  } else if (input.operation === "change") {
    const { error } = await supabase.from("portfolio_admins").update({ role: input.role }).eq("user_id", userId);
    if (error) throw new Error("Could not change this role.");
  } else {
    const { error } = await supabase.from("portfolio_admins").delete().eq("user_id", userId);
    if (error) throw new Error("Could not revoke this access.");
  }
  refreshCms();
}

type BackupPayload = {
  version: 1;
  exportedAt: string;
  profiles: unknown[];
  items: unknown[];
  skills: unknown[];
  posts: unknown[];
  documents: unknown[];
  settings: unknown[];
};

export async function exportPortfolioBackup() {
  const supabase = await requireRole(["super_admin"]);
  const [profiles, items, skills, posts, documents, settings] = await Promise.all([
    supabase.from("profiles").select("*"),
    supabase.from("portfolio_items").select("*"),
    supabase.from("portfolio_skills").select("*"),
    supabase.from("portfolio_posts").select("*"),
    supabase.from("portfolio_documents").select("*"),
    supabase.from("portfolio_site_settings").select("*"),
  ]);
  if ([profiles, items, skills, posts, documents, settings].some((result) => result.error)) throw new Error("Could not create the backup.");
  const backup: BackupPayload = { version: 1, exportedAt: new Date().toISOString(), profiles: profiles.data ?? [], items: items.data ?? [], skills: skills.data ?? [], posts: posts.data ?? [], documents: documents.data ?? [], settings: settings.data ?? [] };
  return JSON.stringify(backup, null, 2);
}

export async function restorePortfolioBackup(value: string) {
  const supabase = await requireRole(["super_admin"]);
  if (typeof value !== "string" || value.length > 5_000_000) throw new Error("Backup file is too large or invalid.");
  let backup: BackupPayload;
  try { backup = JSON.parse(value) as BackupPayload; }
  catch { throw new Error("The backup file is not valid JSON."); }
  if (backup.version !== 1 || !Array.isArray(backup.profiles) || !Array.isArray(backup.items) || !Array.isArray(backup.skills) || !Array.isArray(backup.posts) || !Array.isArray(backup.documents) || !Array.isArray(backup.settings)) {
    throw new Error("This backup version is not supported.");
  }
  for (const [table, rows, conflict] of [
    ["profiles", backup.profiles, "id"],
    ["portfolio_items", backup.items, "id"],
    ["portfolio_skills", backup.skills, "label"],
    ["portfolio_posts", backup.posts, "id"],
    ["portfolio_documents", backup.documents, "id"],
    ["portfolio_site_settings", backup.settings, "id"],
  ] as const) {
    if (!rows.length) continue;
    const { error } = await supabase.from(table).upsert(rows as never[], { onConflict: conflict });
    if (error) throw new Error("Backup restore stopped while importing " + table + ". Existing rows were preserved.");
  }
  refreshCms();
}

export async function updateContactMessageStatus(id: string, status: "read" | "archived") {
  const supabase = await requireRole(["super_admin", "editor"]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid message.");
  const { error } = await supabase.from("contact_messages").update({ status }).eq("id", id);
  if (error) throw new Error("Could not update the message status.");
  revalidatePath("/admin");
}

export async function deleteContactMessage(id: string) {
  const supabase = await requireRole(["super_admin"]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid message.");
  const { error } = await supabase.from("contact_messages").delete().eq("id", id);
  if (error) throw new Error("Could not delete this message.");
  revalidatePath("/admin");
}

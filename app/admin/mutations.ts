"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getLegacyPortfolio } from "@/lib/legacy-content";
import { PORTFOLIO_SECTIONS, type PortfolioItem, type PortfolioProfile } from "@/lib/types";

const CONTENT_ROLES = ["super_admin", "editor", "content_manager"] as const;
const PROFILE_ROLES = ["super_admin", "editor"] as const;
type PortfolioRole = (typeof CONTENT_ROLES)[number] | "viewer";

function text(value: unknown, label: string, maxLength: number, required = false) {
  if (typeof value !== "string") throw new Error(`${label} must be text.`);
  const normalized = value.trim();
  if (required && !normalized) throw new Error(`${label} is required.`);
  if (normalized.length > maxLength) throw new Error(`${label} is too long.`);
  return normalized;
}

async function authorize(allowed: readonly PortfolioRole[]) {
  const supabase = await createServerSupabaseClient();
  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claims?.claims?.sub) throw new Error("Sign in is required.");
  const { data: role, error } = await supabase.rpc("current_portfolio_role");
  if (error || !role || !allowed.includes(role as PortfolioRole)) throw new Error("Your account does not have permission for this change.");
  return supabase;
}

function revalidatePortfolio() {
  revalidatePath("/");
  revalidatePath("/admin");
}

export async function savePortfolioProfile(profile: PortfolioProfile) {
  const supabase = await authorize(PROFILE_ROLES);
  const fullName = text(profile?.fullName, "Name", 160, true);
  const email = text(profile?.email, "Email", 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
  const photoPath = profile?.photoPath ? text(profile.photoPath, "Photo path", 400) : null;
  if (photoPath && !photoPath.startsWith("profile/")) throw new Error("Invalid profile photo path.");
  const { error } = await supabase.from("profiles").upsert({
    id: "main", full_name: fullName, title: text(profile.title, "Title", 180), summary: text(profile.summary, "Summary", 6000),
    email, phone: text(profile.phone, "Phone", 80), location: text(profile.location, "Location", 180),
    github: text(profile.github, "GitHub", 500), linkedin: text(profile.linkedin, "LinkedIn", 500),
    facebook: text(profile.facebook, "Facebook", 500), instagram: text(profile.instagram, "Instagram", 500),
    telegram: text(profile.telegram, "Telegram", 180), x_handle: text(profile.xHandle, "X handle", 180),
    photo_path: photoPath, photo_url: profile?.photoUrl ? text(profile.photoUrl, "Photo URL", 1200) : null,
  }, { onConflict: "id" });
  if (error) throw new Error("Could not save the profile. Check the database connection and permissions.");
  revalidatePortfolio();
}

export async function savePortfolioItem(item: PortfolioItem) {
  const supabase = await authorize(CONTENT_ROLES);
  const sections = new Set<string>(PORTFOLIO_SECTIONS.map(([key]) => key));
  const section = text(item?.section, "Section", 50, true);
  if (!sections.has(section)) throw new Error("Select a valid portfolio section.");
  const title = text(item?.title, "Title", 240, true);
  const url = text(item?.url, "Link", 1200);
  if (url) {
    try { if (!["http:", "https:"].includes(new URL(url).protocol)) throw new Error(); }
    catch { throw new Error("Use a valid http or https link."); }
  }
  const imagePath = item?.imagePath ? text(item.imagePath, "Image path", 400) : null;
  if (imagePath && !imagePath.startsWith("items/")) throw new Error("Invalid portfolio image path.");
  const values = {
    section, title, organization: text(item.organization, "Organization", 240),
    date_label: text(item.date, "Date", 120), description: text(item.description, "Description", 8000),
    url, image_path: imagePath, image_url: item.imageUrl ? text(item.imageUrl, "Image URL", 1200) : null,
    sort_order: Number.isInteger(item.sortOrder) ? Math.max(0, Math.min(item.sortOrder, 100000)) : 0,
  };
  const result = item.id
    ? await supabase.from("portfolio_items").update(values).eq("id", item.id).select("id").single()
    : await supabase.from("portfolio_items").insert(values).select("id").single();
  if (result.error || !result.data) throw new Error("Could not save this portfolio entry.");
  revalidatePortfolio();
  return result.data.id as string;
}

export async function deletePortfolioItem(id: string) {
  const supabase = await authorize(CONTENT_ROLES);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error("Invalid portfolio entry.");
  const { data: item, error: readError } = await supabase.from("portfolio_items").select("image_path").eq("id", id).single();
  if (readError || !item) throw new Error("This portfolio entry could not be found.");
  const { error } = await supabase.from("portfolio_items").delete().eq("id", id);
  if (error) throw new Error("Could not delete this portfolio entry.");
  // Keep the file in the media library. It may be shared by a blog cover or
  // another portfolio record; the guarded media action owns file deletion.
  revalidatePortfolio();
}

export async function createPortfolioSkill(labelValue: string) {
  const supabase = await authorize(CONTENT_ROLES);
  const label = text(labelValue, "Skill", 100, true);
  const { data, error } = await supabase.from("portfolio_skills").insert({ label }).select("id, sort_order").single();
  if (error || !data) throw new Error("Could not add this skill. It may already exist.");
  revalidatePortfolio();
  return { id: data.id as string, label, sortOrder: data.sort_order as number };
}

export async function deletePortfolioSkill(labelValue: string) {
  const supabase = await authorize(CONTENT_ROLES);
  const label = text(labelValue, "Skill", 100, true);
  const { error } = await supabase.from("portfolio_skills").delete().eq("label", label);
  if (error) throw new Error("Could not remove this skill.");
  revalidatePortfolio();
}

export async function importPortfolioSeed() {
  const supabase = await authorize(CONTENT_ROLES);
  const { profile, items, skills } = getLegacyPortfolio();
  const profileResult = await supabase.from("profiles").upsert({
    id: "main", full_name: profile.fullName, title: profile.title, summary: profile.summary, email: profile.email,
    phone: profile.phone, location: profile.location, github: profile.github, linkedin: profile.linkedin,
    facebook: profile.facebook, instagram: profile.instagram, telegram: profile.telegram, x_handle: profile.xHandle,
    photo_path: profile.photoPath, photo_url: profile.photoUrl,
  }, { onConflict: "id", ignoreDuplicates: true });
  if (profileResult.error) throw new Error("Could not import the original profile.");
  if (skills.length) {
    const result = await supabase.from("portfolio_skills").upsert(skills.map((skill, sort_order) => ({ label: skill.label, sort_order })), { onConflict: "label" });
    if (result.error) throw new Error("Could not import the original skills.");
  }
  if (items.length) {
    const result = await supabase.from("portfolio_items").upsert(items.map((item, sort_order) => ({
      section: item.section, title: item.title, organization: item.organization, date_label: item.date,
      description: item.description, url: item.url, image_path: item.imagePath, image_url: item.imageUrl,
      sort_order, seed_key: item.legacyKey,
    })), { onConflict: "seed_key" });
    if (result.error) throw new Error("Could not import the original portfolio entries.");
  }
  revalidatePortfolio();
}

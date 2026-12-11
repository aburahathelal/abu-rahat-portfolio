import { createClient } from "@supabase/supabase-js";
import { getLegacyPortfolio } from "./legacy-content";
import { MEDIA_BUCKET, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase/config";
import type { PortfolioData, PortfolioItem, PortfolioProfile, PortfolioSkill } from "./types";

export type PortfolioReadResult = {
  data: PortfolioData;
  configured: boolean;
  needsImport: boolean;
  readError: boolean;
};

export async function getPortfolioData(): Promise<PortfolioReadResult> {
  const seed = getLegacyPortfolio();
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    return { data: seed, configured: false, needsImport: true, readError: false };
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const [profileResult, itemResult, skillResult] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", "main").maybeSingle(),
      supabase.from("portfolio_items").select("*").order("section").order("sort_order").order("created_at"),
      supabase.from("portfolio_skills").select("*").order("sort_order").order("created_at"),
    ]);

    if (profileResult.error || itemResult.error || skillResult.error) {
      return { data: seed, configured: true, needsImport: true, readError: true };
    }

    const rows = itemResult.data ?? [];
    const skillRows = skillResult.data ?? [];
    const profileRow = profileResult.data;
    const importedKeys = new Set(rows.map((row) => row.seed_key).filter((key): key is string => Boolean(key)));
    const importedSkills = new Set(skillRows.map((skill) => skill.label));
    const needsImport =
      !profileRow ||
      seed.items.some((item) => item.legacyKey && !importedKeys.has(item.legacyKey)) ||
      seed.skills.some((skill) => !importedSkills.has(skill.label));

    const imageUrl = (path: string | null) =>
      path ? supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl : null;

    const profile: PortfolioProfile = profileRow
      ? {
          id: profileRow.id,
          fullName: profileRow.full_name,
          title: profileRow.title,
          summary: profileRow.summary,
          email: profileRow.email,
          phone: profileRow.phone,
          location: profileRow.location,
          github: profileRow.github,
          linkedin: profileRow.linkedin,
          facebook: profileRow.facebook,
          instagram: profileRow.instagram,
          telegram: profileRow.telegram,
          xHandle: profileRow.x_handle,
          photoPath: profileRow.photo_path,
          photoUrl: imageUrl(profileRow.photo_path) ?? profileRow.photo_url ?? null,
        }
      : seed.profile;

    const items: PortfolioItem[] = rows.map((row) => ({
      id: row.id,
      legacyKey: row.seed_key ?? undefined,
      section: row.section,
      title: row.title,
      organization: row.organization,
      date: row.date_label,
      description: row.description,
      url: row.url,
      imagePath: row.image_path,
      imageUrl: imageUrl(row.image_path) ?? row.image_url ?? null,
      sortOrder: row.sort_order,
    }));

    const skills: PortfolioSkill[] = skillRows.map((row) => ({
      id: row.id,
      label: row.label,
      sortOrder: row.sort_order,
    }));

    return { data: { profile, items, skills }, configured: true, needsImport, readError: false };
  } catch {
    return { data: seed, configured: true, needsImport: true, readError: true };
  }
}

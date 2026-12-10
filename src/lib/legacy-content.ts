import legacy from "../../legacy-seed.json";
import type { PortfolioData, PortfolioItem, PortfolioProfile, PortfolioSkill } from "./types";

type LegacyItem = {
  title?: string;
  organization?: string;
  date?: string;
  description?: string;
  url?: string;
  image?: string;
  type?: string;
};

type LegacyData = {
  profile: Record<string, string>;
  skills: string[];
  experience: LegacyItem[];
  education: LegacyItem[];
  projects: LegacyItem[];
  leadership: LegacyItem[];
  achievements: LegacyItem[];
  additional: LegacyItem[];
  generic: Record<string, LegacyItem[]>;
};

const original = legacy as unknown as LegacyData;

export function getLegacyPortfolio(): PortfolioData {
  const profile: PortfolioProfile = {
    fullName: original.profile.name ?? "Abu Rahat Helal Sikder",
    title: original.profile.title ?? "",
    summary: original.profile.summary ?? "",
    email: original.profile.email ?? "",
    phone: original.profile.phone ?? "",
    location: original.profile.location ?? "",
    github: original.profile.github ?? "",
    linkedin: original.profile.linkedin ?? "",
    facebook: original.profile.facebook ?? "",
    instagram: original.profile.instagram ?? "",
    telegram: original.profile.telegram ?? "",
    xHandle: original.profile.x ?? "",
    photoPath: null,
    photoUrl: null,
  };

  const items: PortfolioItem[] = [];
  const primarySections = ["experience", "education", "projects", "leadership", "achievements", "additional"] as const;
  for (const section of primarySections) {
    for (const [index, item] of (original[section] ?? []).entries()) {
      items.push(toPortfolioItem(item, section, index, `${section}:${index}`));
    }
  }
  for (const [section, rows] of Object.entries(original.generic ?? {})) {
    for (const [index, item] of rows.entries()) {
      items.push(toPortfolioItem(item, section, index, `generic:${section}:${index}`));
    }
  }

  const skills: PortfolioSkill[] = original.skills.map((label, sortOrder) => ({ label, sortOrder }));
  return { profile, items, skills };
}

function toPortfolioItem(item: LegacyItem, section: string, sortOrder: number, legacyKey: string): PortfolioItem {
  return {
    legacyKey,
    section,
    title: item.title ?? "",
    organization: item.organization ?? "",
    date: item.date ?? item.type ?? "",
    description: item.description ?? "",
    url: item.url ?? "",
    imagePath: null,
    imageUrl: item.image ?? null,
    sortOrder,
  };
}

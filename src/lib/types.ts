export type PortfolioProfile = {
  id?: string;
  fullName: string;
  title: string;
  summary: string;
  email: string;
  phone: string;
  location: string;
  github: string;
  linkedin: string;
  facebook: string;
  instagram: string;
  telegram: string;
  xHandle: string;
  photoPath: string | null;
  photoUrl: string | null;
};

export type PortfolioItem = {
  id?: string;
  legacyKey?: string;
  section: string;
  title: string;
  organization: string;
  date: string;
  description: string;
  url: string;
  imagePath: string | null;
  imageUrl: string | null;
  sortOrder: number;
};

export type PortfolioSkill = {
  id?: string;
  label: string;
  sortOrder: number;
};

export type PortfolioData = {
  profile: PortfolioProfile;
  items: PortfolioItem[];
  skills: PortfolioSkill[];
};

export type PortfolioRole = "super_admin" | "editor" | "content_manager" | "viewer";

export const PORTFOLIO_SECTIONS = [
  ["experience", "Experience"],
  ["education", "Education"],
  ["projects", "Projects"],
  ["leadership", "Leadership & Organizations"],
  ["achievements", "Achievements & Awards"],
  ["additional", "Additional Information"],
  ["certificates", "Certificates"],
  ["features", "Featured"],
  ["licenses", "Licenses"],
  ["courses", "Courses"],
  ["recommendations", "Recommendations"],
  ["volunteering", "Volunteer Experience"],
  ["publications", "Publications"],
  ["patents", "Patents"],
  ["testscores", "Test Scores"],
  ["honors", "Honors & Awards"],
  ["languages", "Languages"],
  ["organizations", "Organizations"],
  ["causes", "Causes"],
] as const;

export const SECTION_LABELS = Object.fromEntries(PORTFOLIO_SECTIONS) as Record<string, string>;
export const PUBLIC_SECTIONS = ["experience", "education", "projects", "leadership", "achievements", "additional"];

export type CmsPost = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  coverPath: string | null;
  status: "draft" | "published";
  seoTitle: string;
  seoDescription: string;
  publishedAt: string | null;
};

export type CmsDocument = { id: string; name: string; path: string; kind: "resume" | "certificate" | "other"; url: string };
export type CmsSetting = { siteTitle: string; metaDescription: string; canonicalUrl: string; ogImagePath: string | null };
export type CmsMessage = { id: string; name: string; email: string; subject: string; message: string; status: "new" | "read" | "archived"; createdAt: string };
export type CmsMember = { userId: string; role: string };
export type CmsActivity = { id: number; actorId: string | null; action: string; resource: string; resourceId: string | null; createdAt: string };
export type CmsMedia = { path: string; name: string; url: string; bucket: "portfolio-media" | "portfolio-documents"; contentType: string | null; createdAt: string | null };

export type CmsAdminData = {
  available: boolean;
  posts: CmsPost[];
  documents: CmsDocument[];
  settings: CmsSetting;
  messages: CmsMessage[];
  members: CmsMember[];
  activity: CmsActivity[];
  media: CmsMedia[];
};

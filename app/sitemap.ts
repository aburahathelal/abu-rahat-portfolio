import type { MetadataRoute } from "next";
import { getPublishedPosts } from "@/lib/blog-data";
import { getSiteOrigin } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = getSiteOrigin();
  const posts = await getPublishedPosts();
  return [
    { url: new URL("/", origin).toString(), changeFrequency: "weekly", priority: 1 },
    { url: new URL("/blog", origin).toString(), changeFrequency: "weekly", priority: 0.7 },
    { url: new URL("/resume", origin).toString(), changeFrequency: "monthly", priority: 0.5 },
    ...posts.map((post) => ({
      url: new URL(`/blog/${post.slug}`, origin).toString(),
      lastModified: post.publishedAt ? new Date(post.publishedAt) : undefined,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}

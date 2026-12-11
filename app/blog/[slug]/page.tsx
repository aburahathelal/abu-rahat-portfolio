import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getBlogCoverUrl, getPublishedPost } from "@/lib/blog-data";
import { formatPortfolioDate } from "@/lib/date-format";
import { getSiteOrigin } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) return { title: "Article not found", robots: { index: false, follow: true } };
  return {
    title: post.seoTitle || post.title,
    description: post.seoDescription || post.excerpt,
    alternates: { canonical: new URL(`/blog/${post.slug}`, getSiteOrigin()).toString() },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) notFound();
  const image = getBlogCoverUrl(post.coverPath);
  return <main className="blog-page"><article className="blog-article"><Link className="text-link" href="/blog">← All writing</Link><p className="eyebrow">Notes & writing</p><h1>{post.title}</h1>{post.publishedAt && <p className="blog-date">{formatPortfolioDate(post.publishedAt)}</p>}{image && <div className="blog-cover"><Image src={image} alt="" fill sizes="(max-width: 760px) 100vw, 900px" /></div>}<p className="blog-excerpt">{post.excerpt}</p><div className="blog-body">{post.body}</div></article></main>;
}

import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { getBlogCoverUrl, getPublishedPosts } from "@/lib/blog-data";
import { formatPortfolioDate } from "@/lib/date-format";
import { getSiteOrigin } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Notes & writing",
  description: "Articles and notes from Abu Rahat Helal Sikder.",
  alternates: { canonical: new URL("/blog", getSiteOrigin()).toString() },
};
export const dynamic = "force-dynamic";

export default async function BlogPage() {
  const posts = await getPublishedPosts();
  return <main className="blog-page"><header className="blog-heading"><Link className="text-link" href="/">← Portfolio</Link><p className="eyebrow">Writing & notes</p><h1>Ideas in progress.</h1><p>Notes on software, design and the work behind each project.</p></header>
    {posts.length ? <div className="blog-grid">{posts.map((post) => {
      const image = getBlogCoverUrl(post.coverPath);
      return <Link className="blog-card" href={"/blog/" + post.slug} key={post.id}>{image && <span className="blog-card-image"><Image src={image} alt="" fill sizes="(max-width: 760px) 100vw, 40vw" /></span>}<span className="blog-card-copy"><span className="eyebrow">{post.publishedAt ? formatPortfolioDate(post.publishedAt) : "Article"}</span><strong>{post.title}</strong><span>{post.excerpt}</span><b>Read article ↗</b></span></Link>;
    })}</div> : <div className="blog-empty"><p>No articles are published yet.</p><Link className="button secondary" href="/">Return to portfolio</Link></div>}
  </main>;
}

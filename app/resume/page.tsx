import type { Metadata } from "next";
import Link from "next/link";
import { getPublicPortfolioDocuments } from "@/lib/document-data";
import { getSiteOrigin } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Resume & documents",
  description: "Public resume and documents for Abu Rahat Helal Sikder.",
  alternates: { canonical: new URL("/resume", getSiteOrigin()).toString() },
};
export const dynamic = "force-dynamic";

export default async function ResumePage() {
  const documents = await getPublicPortfolioDocuments();
  return <main className="blog-page"><header className="blog-heading"><Link className="text-link" href="/">← Portfolio</Link><p className="eyebrow">Documents</p><h1>Resume & credentials.</h1><p>Public documents selected for sharing.</p></header><div className="document-list">{documents.map((document) => <article className="document-card" key={document.id}><div><p className="eyebrow">{document.kind}</p><h2>{document.name}</h2></div><a className="button primary" href={document.url} target="_blank" rel="noreferrer">Open PDF ↗</a></article>)}</div>{documents.length === 0 && <p className="blog-empty">No public documents have been uploaded yet.</p>}</main>;
}

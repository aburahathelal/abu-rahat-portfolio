import Link from "next/link";

export default function NotFound() {
  return <main className="route-state"><p className="eyebrow">404 · Page not found</p><h1>This page isn’t here</h1><p>The link may be old, or the page may have moved.</p><Link className="button" href="/">Back to portfolio</Link></main>;
}

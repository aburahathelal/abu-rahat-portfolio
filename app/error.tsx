"use client";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="route-state"><h1>This page could not load</h1><p>Please try again. Your saved portfolio content is safe.</p><button className="button" onClick={() => reset()}>Try again</button></main>;
}

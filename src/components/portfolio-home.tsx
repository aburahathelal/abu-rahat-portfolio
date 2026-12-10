"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useMemo, useState, type CSSProperties, type PointerEvent } from "react";
import { PUBLIC_SECTIONS, SECTION_LABELS, type PortfolioData, type PortfolioItem } from "@/lib/types";
import { canOptimizePortfolioImage } from "@/lib/image-utils";
import ContactForm from "./contact-form";

type Preview = {
  title: string;
  category: string;
  organization: string;
  date: string;
  description: string;
  imageUrl: string | null;
  url: string;
  initials?: string;
};

function initialsFor(name: string) {
  const words = name.replace(/^(Md\.?|Mst\.?)\s+/i, "").trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => word[0]).join("").toUpperCase() || "AR";
}

function splitName(name: string) {
  const words = name.replace(/^(Md\.?|Mst\.?)\s+/i, "").trim().split(/\s+/).filter(Boolean);
  const split = Math.max(1, Math.ceil(words.length / 2));
  return [words.slice(0, split).join(" "), words.slice(split).join(" ")];
}

function mapPreview(item: PortfolioItem): Preview {
  return {
    title: item.title,
    category: SECTION_LABELS[item.section] ?? "Portfolio",
    organization: item.organization,
    date: item.date,
    description: item.description,
    imageUrl: item.imageUrl,
    url: item.url,
  };
}

export default function PortfolioHome({ data }: { data: PortfolioData }) {
  const { profile, items, skills } = data;
  const [preview, setPreview] = useState<Preview | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [heroTilt, setHeroTilt] = useState({ x: 0, y: 0 });
  const name = splitName(profile.fullName);
  const extraItems = useMemo(() => items.filter((item) => !PUBLIC_SECTIONS.includes(item.section)), [items]);

  useEffect(() => {
    if (!preview) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreview(null);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [preview]);

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(max > 0 ? window.scrollY / max : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (!targets.length) return;
    document.documentElement.classList.add("reveal-enabled");
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-revealed");
        observer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -7% 0px", threshold: 0.08 });
    targets.forEach((target) => observer.observe(target));
    return () => {
      observer.disconnect();
      document.documentElement.classList.remove("reveal-enabled");
    };
  }, [items.length, skills.length]);

  function handleHeroPointer(event: PointerEvent<HTMLDivElement>) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setHeroTilt({ x: ((event.clientX - rect.left) / rect.width - 0.5) * 7, y: ((event.clientY - rect.top) / rect.height - 0.5) * -6 });
  }

  function resetHeroPointer() {
    setHeroTilt({ x: 0, y: 0 });
  }

  function showProfilePreview() {
    setPreview({
      title: profile.fullName,
      category: "Profile",
      organization: profile.title,
      date: profile.location,
      description: profile.summary,
      imageUrl: profile.photoUrl || "/profile-logo.jpeg",
      url: "",
      initials: initialsFor(profile.fullName),
    });
  }

  const itemsFor = (section: string) => {
    if (section === "additional") return [...items.filter((item) => item.section === section), ...extraItems];
    return items.filter((item) => item.section === section);
  };

  const sections = [
    ["experience", "Experience", "Work across media, design, and teaching"],
    ["education", "Education", "Academic background"],
    ["projects", "Projects", "Selected software and creative work"],
    ["leadership", "Leadership & organizations", "Teams, roles, and campus involvement"],
    ["achievements", "Achievements & awards", "Academic and extracurricular milestones"],
    ["additional", "Beyond the résumé", "Interests and additional experience"],
  ] as const;

  return (
    <>
      <div className="scroll-meter" aria-hidden="true"><span style={{ transform: `scaleX(${scrollProgress})` }} /></div>
      <header className="site-header">
        <div className="nav-shell">
          <Link className="wordmark" href="#home" aria-label="Abu Rahat home"><Image src="/profile-logo.jpeg" alt="Abu Rahat Helal Sikder" width={42} height={42} priority /></Link>
          <nav className="main-nav" aria-label="Main navigation">
            <a href="#about">About</a><a href="#experience">Experience</a><a href="#projects">Projects</a><a href="#skills">Skills</a><a href="#contact">Contact</a><Link href="/blog">Blog</Link><Link href="/resume">CV</Link>
          </nav>
          <Link className="button nav-admin" href="/admin/login">Admin sign in <span aria-hidden="true">↗</span></Link>
        </div>
      </header>

      <main>
        <section className="hero-viewport" id="home">
          <div className="hero-shell">
            <div className="hero-copy" data-reveal>
              <h1>{name[0]}{name[1] && <span>{name[1]}</span>}</h1>
              <p className="hero-title">{profile.title}</p>
              <p className="hero-summary">{profile.summary}</p>
              <div className="hero-actions">
                <a className="button primary" href="#projects">Explore selected work</a>
                <a className="button secondary" href={`mailto:${profile.email}`}>Get in touch</a>
              </div>
              <div className="hero-meta"><span>{profile.location}</span><span>{profile.email}</span></div>
            </div>

            <div
              className="hero-scene"
              onPointerMove={handleHeroPointer}
              onPointerLeave={resetHeroPointer}
              style={{ "--tilt-x": `${heroTilt.x}deg`, "--tilt-y": `${heroTilt.y}deg` } as CSSProperties}
            >
              <div className="scene-particles" aria-hidden="true" />
              <div className="scene-orbit orbit-a" aria-hidden="true" />
              <div className="scene-orbit orbit-b" aria-hidden="true" />
              <button className="portrait-object has-photo" onClick={showProfilePreview} aria-label="Preview profile portrait">
                <Image src={profile.photoUrl || "/profile-logo.jpeg"} alt={`Portrait of ${profile.fullName}`} fill sizes="(max-width: 760px) 40vw, 260px" priority unoptimized={!canOptimizePortfolioImage(profile.photoUrl || "/profile-logo.jpeg")} />
                <span className="portrait-caption">Profile portrait</span>
              </button>
              <div className="workbench-object" aria-hidden="true">
                <div className="workbench-top"><span>ARH / PORTFOLIO</span><span className="online-dot" /></div>
                <p className="workbench-kicker">COMPUTER SCIENCE</p>
                <div className="workbench-heading">Build<br /><strong>with purpose</strong></div>
                <div className="workbench-bars"><i /><i /><i /></div>
                <div className="workbench-bottom"><span>DESIGN · CODE · RESEARCH</span><b>↗</b></div>
              </div>
              <div className="cube-object" aria-hidden="true"><span>AR</span><i /><i /><i /><i /><i /></div>
              <div className="scene-chip chip-a" aria-hidden="true">Software</div>
              <div className="scene-chip chip-b" aria-hidden="true">Creative media</div>
              <p className="scene-index" aria-hidden="true">01 / 06</p>
            </div>
          </div>
          <a className="scroll-cue" href="#about"><span />Scroll to explore</a>
        </section>

        <section className="content-section about-section" id="about" data-reveal>
          <div className="section-shell about-layout">
            <SectionHeading number="01" eyebrow="A little context" title="About me" />
            <div className="about-copy"><p>{profile.summary}</p><div className="about-facts"><span>{profile.location}</span><span>{profile.email}</span><span>{profile.phone}</span></div></div>
          </div>
        </section>

        <section className="content-section skills-section" id="skills" data-reveal>
          <div className="section-shell">
            <SectionHeading number="02" eyebrow="What I work with" title="Skills & tools" />
            <div className="skill-constellation"><span className="constellation-core" aria-hidden="true">TOOLKIT</span><div className="skill-cloud">{skills.map((skill) => <button key={skill.id ?? skill.label} onClick={() => setPreview({ title: skill.label, category: "Skill", organization: "", date: "", description: `${skill.label} is listed among the skills and tools used in this portfolio.`, imageUrl: null, url: "" })}>{skill.label}<span aria-hidden="true">↗</span></button>)}</div></div>
          </div>
        </section>

        {sections.map(([key, title, eyebrow], index) => {
          const sectionItems = itemsFor(key);
          if (sectionItems.length === 0) return null;
          return (
            <section className={`content-section section-${key}`} id={key} key={key} data-reveal>
              <div className="section-shell">
                <SectionHeading number={String(index + 3).padStart(2, "0")} eyebrow={eyebrow} title={title} />
                <div className={`portfolio-grid${key === "experience" || key === "leadership" ? " timeline-grid" : ""}`}>
                  {sectionItems.map((item, itemIndex) => <PortfolioCard key={item.id ?? item.legacyKey ?? `${item.section}-${itemIndex}`} item={item} index={itemIndex} featured={key === "projects" && itemIndex === 0} onOpen={() => setPreview(mapPreview(item))} />)}
                </div>
              </div>
            </section>
          );
        })}

        <section className="content-section contact-section" id="contact" data-reveal>
          <div className="section-shell contact-layout">
            <div><p className="eyebrow">Have a project, opportunity, or idea?</p><h2>Let’s make<br /><span>something useful</span></h2><a className="button primary" href={`mailto:${profile.email}`}>Start a conversation <span aria-hidden="true">↗</span></a></div>
            <div className="contact-details">
              <ContactRow label="Email" value={profile.email} href={`mailto:${profile.email}`} />
              <ContactRow label="Phone" value={profile.phone} href={`tel:${profile.phone}`} />
              <ContactRow label="Location" value={profile.location} />
              <div className="social-row">
                {[["GitHub", profile.github], ["LinkedIn", profile.linkedin], ["Facebook", profile.facebook], ["Instagram", profile.instagram], ["Telegram", profile.telegram], ["X", profile.xHandle]].filter(([, value]) => Boolean(value)).map(([label, value]) => <a key={label as string} href={String(value).startsWith("http") ? String(value) : label === "Telegram" ? `https://t.me/${String(value).replace(/^@/, "")}` : `https://x.com/${String(value).replace(/^@/, "")}`} target="_blank" rel="noreferrer">{label as string} ↗</a>)}
              </div>
              <ContactForm />
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer"><div className="section-shell"><span>© {new Date().getFullYear()} {profile.fullName}</span><span>Software · Design · Research</span><Link href="/admin/login">Admin</Link></div></footer>

      {preview && <PreviewDialog preview={preview} onClose={() => setPreview(null)} />}
    </>
  );
}

function SectionHeading({ number, eyebrow, title }: { number: string; eyebrow: string; title: string }) {
  return <div className="section-heading"><span className="section-number">{number}</span><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div></div>;
}

function PortfolioCard({ item, index, featured, onOpen }: { item: PortfolioItem; index: number; featured: boolean; onOpen: () => void }) {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: x * 7, y: y * -6 });
  }
  return (
    <button className={`portfolio-card reveal-item${featured ? " project-showcase" : ""}`} data-reveal style={{ "--card-tilt-x": `${tilt.x}deg`, "--card-tilt-y": `${tilt.y}deg` } as CSSProperties} onPointerMove={handlePointerMove} onPointerLeave={() => setTilt({ x: 0, y: 0 })} onClick={onOpen}>
      <span className={`card-art art-${index % 4}`}>{item.imageUrl ? <Image src={item.imageUrl} alt="" fill sizes={featured ? "(max-width: 760px) 100vw, 50vw" : "(max-width: 760px) 100vw, 40vw"} unoptimized={!canOptimizePortfolioImage(item.imageUrl)} /> : <span className="art-mark">{String(index + 1).padStart(2, "0")}</span>}</span>
      <span className="card-copy"><span className="meta-line">{item.date || SECTION_LABELS[item.section]}</span><strong>{item.title}</strong><span className="card-org">{item.organization}</span><span className="card-desc">{item.description}</span><span className="preview-hint">Open preview <b aria-hidden="true">↗</b></span></span>
    </button>
  );
}

function ContactRow({ label, value, href }: { label: string; value: string; href?: string }) {
  if (!value) return null;
  return <div className="contact-row"><span>{label}</span>{href ? <a href={href}>{value}</a> : <strong>{value}</strong>}</div>;
}

function PreviewDialog({ preview, onClose }: { preview: Preview; onClose: () => void }) {
  return (
    <div className="preview-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`preview-dialog${preview.imageUrl || preview.initials ? " has-media" : ""}`} role="dialog" aria-modal="true" aria-labelledby="preview-title">
        <button className="preview-close" onClick={onClose} aria-label="Close preview">×</button>
        {(preview.imageUrl || preview.initials) && <div className="preview-image">{preview.imageUrl ? <Image src={preview.imageUrl} alt={preview.title} fill sizes="(max-width: 760px) 100vw, 50vw" unoptimized={!canOptimizePortfolioImage(preview.imageUrl)} /> : <span>{preview.initials}</span>}</div>}
        <div className="preview-copy"><p className="eyebrow">{preview.category}</p><h2 id="preview-title">{preview.title}</h2>{preview.organization && <p className="preview-org">{preview.organization}</p>}{preview.date && <p className="preview-date">{preview.date}</p>}<p className="preview-description">{preview.description}</p>{preview.url && <a className="button primary" href={preview.url} target="_blank" rel="noreferrer">View project <span aria-hidden="true">↗</span></a>}</div>
      </section>
    </div>
  );
}

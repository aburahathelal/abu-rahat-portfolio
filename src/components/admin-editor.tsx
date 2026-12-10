"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PORTFOLIO_SECTIONS, SECTION_LABELS, type PortfolioData, type PortfolioItem, type PortfolioProfile } from "@/lib/types";
import { signOut } from "../../app/admin/actions";

const emptyItem = (): Omit<PortfolioItem, "id"> => ({ section: "projects", title: "", organization: "", date: "", description: "", url: "", imagePath: null, imageUrl: null, sortOrder: 0 });
const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "item";

export default function AdminEditor({ initialData, needsImport }: { initialData: PortfolioData; needsImport: boolean }) {
  const router = useRouter();
  const [data, setData] = useState(initialData);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [newSkill, setNewSkill] = useState("");
  const [draft, setDraft] = useState<ReturnType<typeof emptyItem> & { id?: string }>(emptyItem());
  const [filter, setFilter] = useState("all");
  const updateProfile = (key: keyof PortfolioProfile, value: string | null) => setData((current) => ({ ...current, profile: { ...current.profile, [key]: value } }));
  const run = async (work: () => Promise<void>, success: string) => {
    setBusy(true); setNotice("");
    try { await work(); setNotice(success); router.refresh(); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Save failed."); }
    finally { setBusy(false); }
  };
  async function upload(file: File, folder: string) {
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) throw new Error("Choose an image under 5 MB.");
    const supabase = createClient();
    const path = `${folder}/${crypto.randomUUID()}-${slug(file.name.replace(/\.[^.]+$/, ""))}.${file.name.split(".").pop()?.toLowerCase() || "jpg"}`;
    const { error } = await supabase.storage.from("portfolio-media").upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw error;
    return { path, url: supabase.storage.from("portfolio-media").getPublicUrl(path).data.publicUrl };
  }
  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(async () => {
      const supabase = createClient();
      const { error } = await supabase.from("profiles").upsert({ id: "main", full_name: data.profile.fullName, title: data.profile.title, summary: data.profile.summary, email: data.profile.email, phone: data.profile.phone, location: data.profile.location, github: data.profile.github, linkedin: data.profile.linkedin, facebook: data.profile.facebook, instagram: data.profile.instagram, telegram: data.profile.telegram, x_handle: data.profile.xHandle, photo_path: data.profile.photoPath, photo_url: data.profile.photoUrl }, { onConflict: "id" });
      if (error) throw error;
    }, "Profile saved to Supabase.");
  }
  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(async () => {
      const supabase = createClient();
      let image = { imagePath: draft.imagePath, imageUrl: draft.imageUrl };
      const file = (event.currentTarget.elements.namedItem("itemImage") as HTMLInputElement | null)?.files?.[0];
      if (file) { const uploaded = await upload(file, "items"); image = { imagePath: uploaded.path, imageUrl: uploaded.url }; }
      const values = { section: draft.section, title: draft.title.trim(), organization: draft.organization.trim(), date_label: draft.date.trim(), description: draft.description.trim(), url: draft.url.trim(), image_path: image.imagePath, image_url: image.imageUrl, sort_order: draft.sortOrder ?? data.items.length };
      const { error } = draft.id ? await supabase.from("portfolio_items").update(values).eq("id", draft.id) : await supabase.from("portfolio_items").insert(values);
      if (error) throw error;
      if (draft.id && image.imagePath !== draft.imagePath && draft.imagePath) await supabase.storage.from("portfolio-media").remove([draft.imagePath]);
      setData((current) => ({ ...current, items: draft.id ? current.items.map((item) => item.id === draft.id ? { ...item, ...draft, ...image } : item) : [...current.items, { ...draft, ...image, sortOrder: current.items.length }] }));
      setDraft(emptyItem()); router.refresh();
    }, draft.id ? "Portfolio item updated." : "Portfolio item added.");
  }
  async function removeItem(item: PortfolioItem) {
    if (!item.id) return;
    await run(async () => {
      const supabase = createClient(); const { error } = await supabase.from("portfolio_items").delete().eq("id", item.id!); if (error) throw error;
      if (item.imagePath) await supabase.storage.from("portfolio-media").remove([item.imagePath]);
      setData((current) => ({ ...current, items: current.items.filter((row) => row.id !== item.id) }));
    }, "Item deleted.");
  }
  async function addSkill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const label = newSkill.trim(); if (!label) return;
    await run(async () => { const supabase = createClient(); const { error } = await supabase.from("portfolio_skills").insert({ label, sort_order: data.skills.length }); if (error) throw error; setData((current) => ({ ...current, skills: [...current.skills, { label, sortOrder: current.skills.length }] })); setNewSkill(""); }, "Skill added.");
  }
  async function removeSkill(label: string) {
    await run(async () => { const supabase = createClient(); const { error } = await supabase.from("portfolio_skills").delete().eq("label", label); if (error) throw error; setData((current) => ({ ...current, skills: current.skills.filter((skill) => skill.label !== label) })); }, "Skill removed.");
  }
  async function importLegacy() {
    await run(async () => {
      const supabase = createClient();
      const { profile, items, skills } = data;
      const p = await supabase.from("profiles").upsert({ id: "main", full_name: profile.fullName, title: profile.title, summary: profile.summary, email: profile.email, phone: profile.phone, location: profile.location, github: profile.github, linkedin: profile.linkedin, facebook: profile.facebook, instagram: profile.instagram, telegram: profile.telegram, x_handle: profile.xHandle, photo_path: profile.photoPath, photo_url: profile.photoUrl }, { onConflict: "id" }); if (p.error) throw p.error;
      if (skills.length) { const r = await supabase.from("portfolio_skills").upsert(skills.map((s, i) => ({ label: s.label, sort_order: i })), { onConflict: "label" }); if (r.error) throw r.error; }
      if (items.length) { const r = await supabase.from("portfolio_items").upsert(items.map((item, i) => ({ section: item.section, title: item.title, organization: item.organization, date_label: item.date, description: item.description, url: item.url, image_path: item.imagePath, image_url: item.imageUrl, sort_order: i, seed_key: item.legacyKey })), { onConflict: "seed_key" }); if (r.error) throw r.error; }
    }, "Original portfolio content imported.");
  }
  async function uploadProfile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; if (!file) return;
    await run(async () => { const asset = await upload(file, "profile"); updateProfile("photoPath", asset.path); updateProfile("photoUrl", asset.url); }, "Photo uploaded. Save the profile to publish it.");
  }
  const visibleItems = filter === "all" ? data.items : data.items.filter((item) => item.section === filter);
  return <main className="admin-page"><header className="admin-top"><div><p className="eyebrow">Private workspace</p><h1>Portfolio admin</h1><p>Changes save to your Supabase project and appear across devices.</p></div><form action={signOut}><button className="button secondary">Sign out</button></form></header>
    {notice && <p className="admin-notice" role="status">{notice}</p>}{needsImport && <section className="admin-panel"><h2>Import original portfolio content</h2><p>Copies the bundled profile, skills and portfolio entries into your cloud database. It is safe to run again.</p><button className="button" disabled={busy} onClick={importLegacy}>Import content</button></section>}
    <form className="admin-panel admin-form" onSubmit={saveProfile}><h2>Profile</h2><label>Full name<input value={data.profile.fullName} onChange={(e) => updateProfile("fullName", e.target.value)} required /></label><label>Professional title<input value={data.profile.title} onChange={(e) => updateProfile("title", e.target.value)} /></label><label className="wide">About<textarea rows={4} value={data.profile.summary} onChange={(e) => updateProfile("summary", e.target.value)} /></label>{(["email","phone","location","github","linkedin","facebook","instagram","telegram","xHandle"] as const).map((key) => <label key={key}>{key === "xHandle" ? "X" : key}<input value={data.profile[key]} onChange={(e) => updateProfile(key, e.target.value)} /></label>)}<label className="wide">Profile photo (image, max 5 MB)<input type="file" accept="image/*" onChange={uploadProfile} />{data.profile.photoUrl && <img className="admin-photo-preview" src={data.profile.photoUrl} alt="Profile preview" />}</label><button className="button" disabled={busy}>Save profile</button></form>
    <section className="admin-panel"><h2>Skills</h2><div className="skill-chips">{data.skills.map((skill) => <span key={skill.label}>{skill.label}<button type="button" aria-label={`Remove ${skill.label}`} onClick={() => removeSkill(skill.label)}>×</button></span>)}</div><form className="inline-form" onSubmit={addSkill}><input aria-label="New skill" placeholder="Add a skill" value={newSkill} onChange={(e) => setNewSkill(e.target.value)} /><button className="button" disabled={busy}>Add skill</button></form></section>
    <section className="admin-panel"><h2>Portfolio entries</h2><form className="admin-form" onSubmit={addItem}><label>Section<select value={draft.section} onChange={(e) => setDraft({ ...draft, section: e.target.value })}>{PORTFOLIO_SECTIONS.map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label><label>Title<input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required /></label><label>Organization<input value={draft.organization} onChange={(e) => setDraft({ ...draft, organization: e.target.value })} /></label><label>Date / type<input value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></label><label className="wide">Description<textarea rows={3} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label><label>Link<input type="url" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} /></label><label>Image (optional)<input name="itemImage" type="file" accept="image/*" /></label><button className="button" disabled={busy}>{draft.id ? "Save entry" : "Add entry"}</button>{draft.id && <button type="button" className="button secondary" onClick={() => setDraft(emptyItem())}>Cancel edit</button>}</form>
      <label className="entry-filter">Show<select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">All sections</option>{PORTFOLIO_SECTIONS.map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label><div className="admin-list">{visibleItems.map((item) => <article className="admin-entry" key={item.id ?? `${item.section}-${item.title}`}><div><strong>{item.title}</strong><p>{SECTION_LABELS[item.section] ?? item.section}{item.organization ? ` · ${item.organization}` : ""}</p></div><div className="entry-tools"><button className="button secondary" onClick={() => setDraft({ ...item })}>Edit</button><button className="button danger" disabled={busy} onClick={() => removeItem(item)}>Delete</button></div></article>)}</div>
    </section>
  </main>;
}

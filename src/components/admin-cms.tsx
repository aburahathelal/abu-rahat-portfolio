"use client";

import { useState, type FormEvent, type ChangeEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { PortfolioData, PortfolioRole } from "@/lib/types";
import type { CmsAdminData, CmsDocument, CmsPost, CmsSetting } from "@/lib/cms-types";
import { formatPortfolioDate } from "@/lib/date-format";
import {
  changePortfolioMember, createCmsDocument, deleteCmsDocument, deleteCmsImage, deleteCmsPost, deleteContactMessage,
  exportPortfolioBackup, restorePortfolioBackup, saveCmsPost, updateCmsSettings, updateContactMessageStatus,
} from "../../app/admin/cms-actions";

type Module = "overview" | "blog" | "media" | "documents" | "messages" | "settings" | "team" | "activity" | "backup";
const roleNames: Record<PortfolioRole, string> = { super_admin: "Super Admin", editor: "Editor", content_manager: "Content Manager", viewer: "Viewer" };
const newPost = (): CmsPost => ({ id: "", slug: "", title: "", excerpt: "", body: "", coverPath: null, status: "draft", seoTitle: "", seoDescription: "", publishedAt: null });
const cleanFilename = (name: string) => name.toLowerCase().replace(/[^a-z0-9.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "upload";

export default function AdminCms({ role, initialData, portfolio }: { role: PortfolioRole; initialData: CmsAdminData; portfolio: PortfolioData }) {
  const router = useRouter();
  const [module, setModule] = useState<Module>("overview");
  const [data, setData] = useState(initialData);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<CmsPost>(newPost());
  const [settings, setSettings] = useState<CmsSetting>(initialData.settings);
  const [memberId, setMemberId] = useState("");
  const [memberRole, setMemberRole] = useState<PortfolioRole>("editor");
  const [restoreFile, setRestoreFile] = useState("");

  const allowedModules: Array<[Module, string]> = [
    ["overview", "Overview"], ["blog", "Blog"], ["media", "Media library"], ["documents", "Resume & documents"],
    ...(role === "super_admin" || role === "editor" ? [["messages", "Contact messages"] as [Module, string]] : []),
    ...(role === "super_admin" ? [["settings", "SEO & settings"], ["team", "Admin roles"], ["activity", "Activity log"], ["backup", "Backup & restore"]] as Array<[Module, string]> : []),
  ];

  async function run(work: () => Promise<void>, success: string) {
    setBusy(true); setNotice("");
    try { await work(); setNotice(success); router.refresh(); }
    catch (error) { setNotice(error instanceof Error ? error.message : "The change could not be saved."); }
    finally { setBusy(false); }
  }

  async function uploadImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; if (!file) return;
    await run(async () => {
      if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) throw new Error("Choose an image under 5 MB.");
      const path = "items/" + crypto.randomUUID() + "-" + cleanFilename(file.name);
      const client = createClient();
      const { error } = await client.storage.from("portfolio-media").upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw new Error("Could not upload this image.");
      setData((current) => ({ ...current, media: [{ path, name: path.split("/").pop() || file.name, url: client.storage.from("portfolio-media").getPublicUrl(path).data.publicUrl, bucket: "portfolio-media", contentType: file.type, createdAt: new Date().toISOString() }, ...current.media] }));
    }, "Image uploaded to the media library.");
    event.target.value = "";
  }

  async function savePost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(async () => {
      const id = await saveCmsPost(draft);
      setData((current) => ({ ...current, posts: [{ ...draft, id }, ...current.posts.filter((post) => post.id !== id)] }));
      setDraft(newPost());
    }, draft.id ? "Blog post updated." : "Blog post saved.");
  }

  async function removePost(post: CmsPost) {
    if (!window.confirm("Delete blog post “" + post.title + "”? This cannot be undone.")) return;
    await run(async () => { await deleteCmsPost(post.id); setData((current) => ({ ...current, posts: current.posts.filter((entry) => entry.id !== post.id) })); }, "Blog post deleted.");
  }

  async function saveDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = (form.elements.namedItem("documentFile") as HTMLInputElement).files?.[0];
    const name = String(new FormData(form).get("documentName") ?? "").trim();
    const kind = String(new FormData(form).get("documentKind") ?? "resume");
    if (!file) { setNotice("Choose a PDF first."); return; }
    await run(async () => {
      if (file.type !== "application/pdf" || file.size > 20 * 1024 * 1024) throw new Error("Choose a PDF under 20 MB.");
      const path = "documents/" + crypto.randomUUID() + "-" + cleanFilename(file.name);
      const client = createClient();
      const { error } = await client.storage.from("portfolio-documents").upload(path, file, { contentType: "application/pdf", upsert: false });
      if (error) throw new Error("Could not upload this PDF.");
      try {
        const id = await createCmsDocument({ name: name || file.name, path, kind });
        setData((current) => ({ ...current, documents: [{ id, name: name || file.name, path, kind: kind as CmsDocument["kind"], url: client.storage.from("portfolio-documents").getPublicUrl(path).data.publicUrl }, ...current.documents] }));
        form.reset();
      } catch (error) {
        await client.storage.from("portfolio-documents").remove([path]);
        throw error;
      }
    }, "PDF added to the library.");
  }

  async function removeDocument(document: CmsDocument) {
    if (!window.confirm("Delete “" + document.name + "”? This also removes its cloud file.")) return;
    await run(async () => { await deleteCmsDocument(document.id); setData((current) => ({ ...current, documents: current.documents.filter((row) => row.id !== document.id) })); }, "Document deleted.");
  }

  async function removeMedia(file: CmsAdminData["media"][number]) {
    if (!window.confirm("Delete image “" + file.name + "”? Only images not used elsewhere can be removed.")) return;
    await run(async () => {
      await deleteCmsImage(file.path);
      setData((current) => ({ ...current, media: current.media.filter((asset) => asset.path !== file.path) }));
    }, "Image removed from the media library.");
  }

  async function setMessageStatus(id: string, status: "read" | "archived") {
    await run(async () => {
      await updateContactMessageStatus(id, status);
      setData((current) => ({ ...current, messages: current.messages.map((message) => message.id === id ? { ...message, status } : message) }));
    }, "Message status updated.");
  }

  async function removeMessage(id: string) {
    if (!window.confirm("Delete this contact message? This cannot be undone.")) return;
    await run(async () => { await deleteContactMessage(id); setData((current) => ({ ...current, messages: current.messages.filter((message) => message.id !== id) })); }, "Message deleted.");
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(async () => { await updateCmsSettings(settings); }, "SEO and website settings saved.");
  }

  async function manageMember(operation: "grant" | "change" | "revoke", userId = memberId, selectedRole = memberRole, event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (operation === "revoke" && !window.confirm("Revoke this administrator's access?")) return;
    await run(async () => {
      await changePortfolioMember({ userId, role: selectedRole, operation });
      if (operation === "grant") setMemberId("");
      else setData((current) => ({ ...current, members: operation === "revoke" ? current.members.filter((member) => member.userId !== userId) : current.members.map((member) => member.userId === userId ? { ...member, role: selectedRole } : member) }));
    }, operation === "grant" ? "Admin access granted." : operation === "change" ? "Admin role changed." : "Admin access revoked.");
  }

  async function downloadBackup() {
    await run(async () => {
      const backup = await exportPortfolioBackup();
      const url = URL.createObjectURL(new Blob([backup], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url; link.download = "abu-rahat-portfolio-backup.json"; link.click();
      URL.revokeObjectURL(url);
    }, "Backup downloaded. File binaries are stored separately in Supabase Storage.");
  }

  async function restoreBackup() {
    if (!restoreFile || !window.confirm("Restore this backup? Matching rows will be updated; unmatched existing content will remain.")) return;
    await run(async () => { await restorePortfolioBackup(restoreFile); }, "Backup content restored.");
    setRestoreFile("");
  }

  const mainContent = !data.available ? (
    <div className="cms-empty" role="status"><h2>CMS modules need their migration</h2><p>Apply migrations 202612100002 and 202612100003 from the Supabase project before using Blog, Media, Inbox, Settings and Backup modules.</p></div>
  ) : module === "overview" ? (
    <div className="cms-overview">
      <div className="cms-stats">
        <article><strong>{portfolio.items.length}</strong><span>Portfolio entries</span></article>
        <article><strong>{portfolio.skills.length}</strong><span>Skills</span></article>
        <article><strong>{data.posts.length}</strong><span>Blog posts</span></article>
        <article><strong>{data.messages.filter((message) => message.status === "new").length}</strong><span>New messages</span></article>
      </div>
      <div className="cms-summary-grid">
        <article><p className="eyebrow">Signed in as</p><h2>{roleNames[role]}</h2><p>Role-based permissions are enforced by server actions and Supabase row-level security.</p></article>
        <article><p className="eyebrow">Cloud media</p><h2>{data.media.length} files</h2><p>Images and public PDF documents stored in Supabase Storage.</p></article>
        <article><p className="eyebrow">Quick links</p><div className="cms-quick-links"><a href="#profile-management">Edit profile</a><a href="#portfolio-management">Edit portfolio entries</a><button onClick={() => setModule("messages")}>Open inbox</button></div></article>
      </div>
    </div>
  ) : module === "blog" && role === "viewer" ? (
    <div><h2>Published blog posts</h2><div className="cms-record-list">{data.posts.filter((post) => post.status === "published").map((post) => <article className="cms-record" key={post.id}><div><strong>{post.title}</strong><p>/{post.slug} · Published</p></div><a className="button secondary" href={`/blog/${post.slug}`} target="_blank" rel="noreferrer">Preview</a></article>)}</div>{data.posts.every((post) => post.status !== "published") && <p>No published posts yet.</p>}</div>
  ) : module === "blog" ? (
    <div className="cms-two-column">
      <form className="admin-form cms-form" onSubmit={savePost}>
        <h2>{draft.id ? "Edit blog post" : "Create blog post"}</h2>
        <label>Title<input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required maxLength={240} /></label>
        <label>URL slug<input value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} required maxLength={180} pattern="[a-z0-9]+(-[a-z0-9]+)*" /></label>
        <label className="wide">Excerpt<textarea rows={2} value={draft.excerpt} onChange={(e) => setDraft({ ...draft, excerpt: e.target.value })} maxLength={800} /></label>
        <label className="wide">Post body<textarea rows={12} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} /></label>
        <label>Cover image<select value={draft.coverPath || ""} onChange={(e) => setDraft({ ...draft, coverPath: e.target.value || null })}><option value="">No cover image</option>{data.media.filter((file) => file.bucket === "portfolio-media").map((file) => <option key={file.path} value={file.path}>{file.name}</option>)}</select></label>
        <label>Status<select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as CmsPost["status"] })}><option value="draft">Draft</option><option value="published">Published</option></select></label>
        <label>SEO title<input value={draft.seoTitle} onChange={(e) => setDraft({ ...draft, seoTitle: e.target.value })} maxLength={240} /></label>
        <label>SEO description<input value={draft.seoDescription} onChange={(e) => setDraft({ ...draft, seoDescription: e.target.value })} maxLength={800} /></label>
        <button className="button" disabled={busy}>{draft.id ? "Save changes" : "Save post"}</button>
        {draft.id && <button type="button" className="button secondary" onClick={() => setDraft(newPost())}>Cancel editing</button>}
      </form>
      <div className="cms-record-list"><h2>Posts</h2>{data.posts.map((post) => <article className="cms-record" key={post.id}><div><strong>{post.title}</strong><p>/{post.slug} · {post.status}</p></div><div className="entry-tools"><button className="button secondary" onClick={() => setDraft(post)}>Edit</button><button className="button danger" disabled={busy} onClick={() => removePost(post)}>Delete</button></div></article>)}</div>
    </div>
  ) : module === "media" ? (
     <div><h2>Media library</h2><p>Images are public portfolio assets. Upload only files intended for display on the website.</p>{role !== "viewer" && <label className="cms-upload">Upload image (max 5 MB)<input type="file" accept="image/*" onChange={uploadImage} /></label>}<div className="media-grid">{data.media.filter((file) => file.bucket === "portfolio-media").map((file) => <article className="media-card" key={file.path}><a className="media-image" href={file.url} target="_blank" rel="noreferrer"><Image src={file.url} alt="" fill sizes="(max-width: 650px) 50vw, 220px" unoptimized /></a><strong>{file.name}</strong><small>{file.contentType || "Image"}</small>{role !== "viewer" && <button className="button danger media-remove" type="button" disabled={busy} onClick={() => removeMedia(file)}>Remove</button>}</article>)}</div></div>
  ) : module === "documents" ? (
    <div className="cms-two-column"><div><h2>Resume & documents</h2><p>Uploaded PDFs are served publicly from the portfolio documents bucket.</p>{role !== "viewer" && <form className="cms-document-form" onSubmit={saveDocument}><label>Display name<input name="documentName" placeholder="Resume — 2026" maxLength={240} /></label><label>Type<select name="documentKind"><option value="resume">Resume / CV</option><option value="certificate">Certificate</option><option value="other">Other document</option></select></label><label>PDF (max 20 MB)<input name="documentFile" type="file" accept="application/pdf,.pdf" required /></label><button className="button" disabled={busy}>Upload PDF</button></form>}</div><div className="cms-record-list">{data.documents.map((document) => <article className="cms-record" key={document.id}><div><strong>{document.name}</strong><p>{document.kind} · <a href={document.url} target="_blank" rel="noreferrer">Open PDF</a></p></div>{role !== "viewer" && <button className="button danger" disabled={busy} onClick={() => removeDocument(document)}>Delete</button>}</article>)}</div></div>
  ) : module === "messages" ? (
     <div><h2>Contact messages</h2>{data.messages.map((message) => <article className="cms-message" key={message.id}><div className="cms-message-head"><div><strong>{message.subject || "Message from " + message.name}</strong><p><a href={"mailto:" + message.email}>{message.name} · {message.email}</a> · {formatPortfolioDate(message.createdAt, true)}</p></div><span className={"message-status status-" + message.status}>{message.status}</span></div><p>{message.message}</p><div className="entry-tools"><button className="button secondary" disabled={busy || message.status === "read"} onClick={() => setMessageStatus(message.id, "read")}>Mark read</button><button className="button secondary" disabled={busy || message.status === "archived"} onClick={() => setMessageStatus(message.id, "archived")}>Archive</button>{role === "super_admin" && <button className="button danger" disabled={busy} onClick={() => removeMessage(message.id)}>Delete</button>}</div></article>)}{data.messages.length === 0 && <p>No messages yet.</p>}</div>
  ) : module === "settings" ? (
    <div className="cms-settings-grid"><form className="cms-document-form" onSubmit={saveSettings}><h2>SEO & website settings</h2><label>Site title<input value={settings.siteTitle} onChange={(e) => setSettings({ ...settings, siteTitle: e.target.value })} maxLength={240} required /></label><label>Meta description<textarea rows={4} value={settings.metaDescription} onChange={(e) => setSettings({ ...settings, metaDescription: e.target.value })} maxLength={800} /></label><label>Canonical URL<input type="url" value={settings.canonicalUrl} onChange={(e) => setSettings({ ...settings, canonicalUrl: e.target.value })} placeholder="https://your-domain.example" /></label><label>Open Graph image path<input value={settings.ogImagePath || ""} onChange={(e) => setSettings({ ...settings, ogImagePath: e.target.value || null })} placeholder="profile/..." /></label><button className="button" disabled={busy}>Save settings</button></form><article className="cms-summary-card"><p className="eyebrow">Public metadata preview</p><strong>{settings.siteTitle}</strong><p>{settings.metaDescription || "The public description is not set yet."}</p></article></div>
  ) : module === "team" ? (
    <div><h2>Admin roles</h2><p>Enter the user&apos;s Supabase Auth UUID. Create the Auth user first in your Supabase project. At least one Super Admin must remain.</p><form className="inline-form cms-member-form" onSubmit={(event) => manageMember("grant", memberId, memberRole, event)}><input aria-label="Supabase Auth user UUID" placeholder="Supabase Auth user UUID" value={memberId} onChange={(event) => setMemberId(event.target.value)} required /><select aria-label="New role" value={memberRole} onChange={(event) => setMemberRole(event.target.value as PortfolioRole)}><option value="super_admin">Super Admin</option><option value="editor">Editor</option><option value="content_manager">Content Manager</option><option value="viewer">Viewer</option></select><button className="button" disabled={busy}>Grant access</button></form><div className="cms-record-list">{data.members.map((member) => <form className="cms-record" key={member.userId} onSubmit={(event) => manageMember("change", member.userId, (new FormData(event.currentTarget).get("role") as PortfolioRole) || "viewer", event)}><div><strong>{member.userId}</strong><p>{roleNames[member.role as PortfolioRole] || member.role}</p></div><select name="role" defaultValue={member.role}><option value="super_admin">Super Admin</option><option value="editor">Editor</option><option value="content_manager">Content Manager</option><option value="viewer">Viewer</option></select><button className="button secondary" disabled={busy}>Save role</button><button type="button" className="button danger" disabled={busy} onClick={() => manageMember("revoke", member.userId, "viewer")}>Revoke</button></form>)}</div></div>
  ) : module === "activity" ? (
     <div><h2>Activity log</h2><p>Recent database changes recorded by Supabase triggers.</p><div className="cms-record-list">{data.activity.map((entry) => <article className="cms-record" key={entry.id}><div><strong>{entry.action} · {entry.resource}</strong><p>{entry.resourceId || "—"} · {formatPortfolioDate(entry.createdAt, true)}</p></div><code>{entry.actorId || "system"}</code></article>)}</div>{data.activity.length === 0 && <p>No activity recorded yet.</p>}</div>
  ) : (
    <div><h2>Backup & restore</h2><p>A JSON backup contains database records and media paths; uploaded binary files remain in Supabase Storage.</p><button className="button" disabled={busy} onClick={downloadBackup}>Download JSON backup</button><form className="cms-document-form restore-form" onSubmit={(event) => { event.preventDefault(); void restoreBackup(); }}><label>Restore a JSON backup<input type="file" accept="application/json,.json" onChange={async (event) => { const file = event.target.files?.[0]; if (file) setRestoreFile(await file.text()); }} /></label><button className="button danger" disabled={busy || !restoreFile}>Restore backup</button></form></div>
  );

  return <section className="admin-panel cms-panel" id="cms-management"><div className="cms-heading"><div><p className="eyebrow">Advanced content workspace</p><h2>CMS dashboard</h2></div><span className="role-badge">{roleNames[role]}</span></div>
    {notice && <p className="admin-notice" role="status">{notice}</p>}
    <nav className="cms-tabs" aria-label="CMS modules">{allowedModules.map(([key, label]) => <button key={key} type="button" className={module === key ? "is-active" : ""} onClick={() => setModule(key)}>{label}</button>)}</nav>
    {!data.available ? mainContent : <div className="cms-content">{mainContent}</div>}
  </section>;
}


"use client";

import { useActionState } from "react";
import { submitContactMessage, type ContactFormState } from "../../app/contact-actions";

const initialState: ContactFormState = { status: "idle", message: "" };

export default function ContactForm() {
  const [state, formAction, pending] = useActionState(submitContactMessage, initialState);
  return (
    <form className="contact-form" action={formAction}>
      <p className="contact-form-title">Send a message</p>
      <label>Name<input name="name" autoComplete="name" required maxLength={120} /></label>
      <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      <label>Subject<input name="subject" maxLength={240} /></label>
      <label>Message<textarea name="message" rows={4} required maxLength={8000} /></label>
      <label className="form-honeypot" aria-hidden="true">Company website<input name="companyWebsite" tabIndex={-1} autoComplete="off" /></label>
      <button className="button primary" type="submit" disabled={pending}>{pending ? "Sending…" : "Send message"}</button>
      {state.message && <p className={state.status === "error" ? "contact-form-status is-error" : "contact-form-status"} role="status">{state.message}</p>}
    </form>
  );
}

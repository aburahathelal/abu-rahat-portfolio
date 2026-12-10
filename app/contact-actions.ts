"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export type ContactFormState = { status: "idle" | "success" | "error"; message: string };

export async function submitContactMessage(_previous: ContactFormState, formData: FormData): Promise<ContactFormState> {
  const honeypot = String(formData.get("companyWebsite") ?? "").trim();
  if (honeypot) return { status: "success", message: "Thanks, your message has been received." };
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const subject = String(formData.get("subject") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  if (name.length < 1 || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || subject.length > 240 || message.length < 1 || message.length > 8000) {
    return { status: "error", message: "Please check your name, email and message, then try again." };
  }
  if (!isSupabaseConfigured()) return { status: "error", message: "The message form is not connected yet. Please use the email link instead." };
  try {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.from("contact_messages").insert({ name, email, subject, message, status: "new" });
    if (error) return { status: "error", message: "Your message could not be sent right now. Please use the email link instead." };
    return { status: "success", message: "Thanks, your message has been received." };
  } catch {
    return { status: "error", message: "The message form is not connected yet. Please use the email link instead." };
  }
}

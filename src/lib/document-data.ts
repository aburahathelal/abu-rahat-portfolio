import { createClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export async function getPublicPortfolioDocuments() {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return [];
  const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.from("portfolio_documents").select("id,name,path,kind").order("sort_order").order("created_at", { ascending: false });
  if (error || !data) return [];
  return data.map((document) => ({ ...document, url: supabase.storage.from("portfolio-documents").getPublicUrl(document.path).data.publicUrl }));
}

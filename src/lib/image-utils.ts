const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicPortfolioMediaPrefix = supabaseUrl
  ? `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/portfolio-media/`
  : "";

export function canOptimizePortfolioImage(source: string) {
  return source.startsWith("/") || Boolean(publicPortfolioMediaPrefix && source.startsWith(publicPortfolioMediaPrefix));
}

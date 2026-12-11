export function getSiteOrigin() {
  const configured = process.env.PORTFOLIO_SITE_URL
    || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
  try {
    return new URL(configured).origin;
  } catch {
    return "http://localhost:3000";
  }
}

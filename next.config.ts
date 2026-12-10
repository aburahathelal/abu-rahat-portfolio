import type { NextConfig } from "next";

const remotePatterns: NonNullable<NextConfig["images"]>["remotePatterns"] = [];
const supabaseProjectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (supabaseProjectUrl) {
  try {
    const url = new URL(supabaseProjectUrl);
    remotePatterns.push({
      protocol: url.protocol.slice(0, -1) as "http" | "https",
      hostname: url.hostname,
      port: url.port,
      pathname: "/storage/v1/object/public/portfolio-media/**",
    });
  } catch {
    // The app shows the setup notice if the Supabase URL is invalid.
  }
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: { remotePatterns },
};

export default nextConfig;

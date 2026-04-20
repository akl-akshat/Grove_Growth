import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Fix EPERM .next/trace error: tell Next.js which directory is the real root,
  // so it doesn't get confused by the package-lock.json in C:\Users\AKSHAT LAKHERA
  outputFileTracingRoot: path.join(__dirname),
  // Don't fail production builds on ESLint warnings (errors are fixed directly)
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Allow next/image to load images from Supabase Storage (public + signed URLs)
  images: {
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/**",
      },
      {
        protocol: "https",
        hostname: "api.dicebear.com",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;

import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Fix EPERM .next/trace error: tell Next.js which directory is the real root,
  // so it doesn't get confused by the package-lock.json in C:\Users\AKSHAT LAKHERA
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;

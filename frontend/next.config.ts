import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.CIRENG_DEV_DIST_DIR || ".next",
  pageExtensions:
    process.env.NODE_ENV === "development"
      ? ["dev.tsx", "tsx", "ts", "jsx", "js"]
      : ["tsx", "ts", "jsx", "js"],
  reactStrictMode: true,
  devIndicators: false,
  experimental: {
    cpus: 1,
  },
};

export default nextConfig;


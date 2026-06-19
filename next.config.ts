import type { NextConfig } from "next";
import path from "path";
import { fileURLToPath } from "url";

const appDir = path.dirname(fileURLToPath(import.meta.url));

const replitDomain = process.env.REPLIT_DEV_DOMAIN;

const nextConfig: NextConfig = {
  // Em dev, usa /tmp (disco local) em vez do filesystem de rede — muito mais rápido.
  // Em build/start de produção, usa .next normalmente.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  turbopack: {
    root: appDir,
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
      ...(replitDomain && {
        allowedOrigins: [replitDomain, `${replitDomain}:5000`],
      }),
    },
  },
  ...(replitDomain && {
    allowedDevOrigins: [replitDomain, `${replitDomain}:5000`],
  }),
  async rewrites() {
    return [
      {
        source: "/__mockup/:path*",
        destination: "http://localhost:23636/__mockup/:path*",
      },
    ];
  },
};

export default nextConfig;

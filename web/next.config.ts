import type { NextConfig } from "next";
import path from "path";
import { fileURLToPath } from "url";

/** Pasta do app Next (`web/`), não o monorepo pai — evita aviso do Turbopack com outro lockfile. */
const appDir = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  turbopack: {
    root: appDir,
  },
};

export default nextConfig;

/**
 * Evita que `npm install` falhe no Windows quando `query_engine-windows.dll.node`
 * está bloqueado por outro processo (ex.: `next dev` em execução).
 * Em CI / build, `prisma generate` roda de novo em `npm run build`.
 */
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

try {
  execSync("npx prisma generate", { cwd: root, stdio: "inherit", env: process.env });
} catch {
  console.warn(
    "\n⚠ postinstall: prisma generate não concluiu (arquivo em uso?). Encerre `next dev` e rode: npx prisma generate\n"
  );
  process.exit(0);
}

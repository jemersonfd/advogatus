/**
 * Evita que `npm install` falhe no Windows quando `query_engine-windows.dll.node`
 * está bloqueado por outro processo (ex.: `next dev` em execução).
 * Este script é a única chamada de `prisma generate` no projeto — `npm run build`
 * não chama mais `prisma generate`; as migrações SQL são aplicadas pelo
 * `prisma migrate deploy` no comando de build do `.replit`.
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

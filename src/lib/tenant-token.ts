import crypto from "node:crypto";

const TOKEN_TTL_MS = 30 * 60 * 1000;

function getSecret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET não configurado");
  return s;
}

function hmac(payload: string): string {
  return crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
}

export function signTenantToken(slug: string): string {
  const normalized = (slug ?? "").trim().toLowerCase();
  const exp = Date.now() + TOKEN_TTL_MS;
  const payload = `${normalized}.${exp}`;
  const sig = hmac(payload);
  return `${payload}.${sig}`;
}

export function verifyTenantToken(token: string | null | undefined): { slug: string } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [slug, expStr, sig] = parts;
  const exp = Number.parseInt(expStr, 10);
  if (!Number.isFinite(exp) || Date.now() > exp) return null;
  const expected = hmac(`${slug}.${exp}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return null;
  if (!crypto.timingSafeEqual(a, b)) return null;
  return { slug };
}

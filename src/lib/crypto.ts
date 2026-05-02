import crypto from "node:crypto";

/**
 * Cifragem simétrica para segredos em repouso (chave da API DataJud).
 *
 * Algoritmo: AES-256-GCM (autenticado).
 * Derivação de chave: SHA-256 do AUTH_SECRET.
 *
 * Formato de saída: `<iv>.<cipher>.<tag>` (cada parte em base64).
 *
 * NOTA: este é o primeiro segredo cifrado do projeto. Outros segredos
 * legados (ex.: `EmailConfig.smtpPassword`) ainda são armazenados em
 * texto puro — uma migração para usar `encryptSecret`/`decryptSecret`
 * está documentada no `replit.md` como tarefa futura.
 */

function getKey(): Buffer {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error(
      "AUTH_SECRET não configurado — necessário para cifrar segredos em repouso."
    );
  }
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptSecret(plain: string): string {
  if (!plain) throw new Error("Texto vazio");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    iv.toString("base64"),
    enc.toString("base64"),
    tag.toString("base64"),
  ].join(".");
}

export function decryptSecret(packed: string): string {
  const parts = packed.split(".");
  if (parts.length !== 3) {
    throw new Error("Formato cifrado inválido");
  }
  const [ivB64, encB64, tagB64] = parts;
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getKey(),
    Buffer.from(ivB64, "base64")
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const dec = Buffer.concat([
    decipher.update(Buffer.from(encB64, "base64")),
    decipher.final(),
  ]);
  return dec.toString("utf8");
}

/**
 * Mascara uma chave para exibição na UI (mostra somente os 4 últimos
 * caracteres). Usar para confirmar visualmente que existe uma chave
 * salva sem revelar o conteúdo.
 */
export function maskSecret(plain: string): string {
  if (!plain) return "";
  const tail = plain.slice(-4);
  return `••••••••${tail}`;
}

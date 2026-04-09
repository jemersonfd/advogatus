"use server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const emailConfigSchema = z.discriminatedUnion("provider", [
  z.object({
    provider: z.literal("SMTP"),
    smtpHost: z.string().min(1),
    smtpPort: z.coerce.number().int().min(1),
    smtpUser: z.string().min(1),
    smtpPassword: z.string().optional(),
    smtpSecure: z.boolean(),
    fromEmail: z.string().email(),
  }),
  z.object({
    provider: z.literal("GMAIL_OAUTH"),
    gmailClientId: z.string().min(1),
    gmailClientSecret: z.string().min(1),
    gmailRefreshToken: z.string().optional(),
    fromEmail: z.string().email(),
  }),
]);

export type EmailConfigState = { error?: string; success?: boolean };

export async function saveEmailConfig(
  _prev: EmailConfigState | undefined,
  formData: FormData
): Promise<EmailConfigState> {
  await requireAdmin();

  const companyId = String(formData.get("companyId") ?? "").trim();
  if (!companyId) return { error: "Selecione uma empresa." };

  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) return { error: "Empresa não encontrada." };

  const provider = formData.get("provider") as string;

  let parsed: z.infer<typeof emailConfigSchema>;
  if (provider === "GMAIL_OAUTH") {
    const r = emailConfigSchema.safeParse({
      provider: "GMAIL_OAUTH",
      gmailClientId: formData.get("gmailClientId"),
      gmailClientSecret: formData.get("gmailClientSecret"),
      gmailRefreshToken: formData.get("gmailRefreshToken") || undefined,
      fromEmail: formData.get("fromEmail"),
    });
    if (!r.success) return { error: r.error.issues[0]?.message ?? "Dados inválidos" };
    parsed = r.data;
  } else {
    const r = emailConfigSchema.safeParse({
      provider: "SMTP",
      smtpHost: formData.get("smtpHost"),
      smtpPort: formData.get("smtpPort"),
      smtpUser: formData.get("smtpUser"),
      smtpPassword: formData.get("smtpPassword") || undefined,
      smtpSecure: formData.get("smtpSecure") === "on",
      fromEmail: formData.get("fromEmail"),
    });
    if (!r.success) return { error: r.error.issues[0]?.message ?? "Dados inválidos" };
    parsed = r.data;
  }

  const existing = await prisma.emailConfig.findUnique({ where: { companyId } });

  if (parsed.provider === "SMTP") {
    await prisma.emailConfig.upsert({
      where: { companyId },
      create: {
        companyId,
        provider: "SMTP",
        smtpHost: parsed.smtpHost,
        smtpPort: parsed.smtpPort,
        smtpUser: parsed.smtpUser,
        smtpPassword: parsed.smtpPassword ?? null,
        smtpSecure: parsed.smtpSecure,
        fromEmail: parsed.fromEmail,
      },
      update: {
        provider: "SMTP",
        smtpHost: parsed.smtpHost,
        smtpPort: parsed.smtpPort,
        smtpUser: parsed.smtpUser,
        ...(parsed.smtpPassword ? { smtpPassword: parsed.smtpPassword } : {}),
        smtpSecure: parsed.smtpSecure,
        fromEmail: parsed.fromEmail,
        gmailClientId: null,
        gmailClientSecret: null,
        gmailRefreshToken: null,
      },
    });
  } else {
    await prisma.emailConfig.upsert({
      where: { companyId },
      create: {
        companyId,
        provider: "GMAIL_OAUTH",
        gmailClientId: parsed.gmailClientId,
        gmailClientSecret: parsed.gmailClientSecret,
        gmailRefreshToken: parsed.gmailRefreshToken ?? null,
        fromEmail: parsed.fromEmail,
      },
      update: {
        provider: "GMAIL_OAUTH",
        gmailClientId: parsed.gmailClientId,
        gmailClientSecret: parsed.gmailClientSecret,
        ...(parsed.gmailRefreshToken ? { gmailRefreshToken: parsed.gmailRefreshToken } : {}),
        fromEmail: parsed.fromEmail,
        smtpHost: null,
        smtpPort: null,
        smtpUser: null,
        smtpPassword: null,
      },
    });
  }

  revalidatePath("/dashboard/configuracoes/email");
  return { success: true };
}

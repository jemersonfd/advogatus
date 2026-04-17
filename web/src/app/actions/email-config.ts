"use server";

import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { ROLES } from "@/lib/roles";
import { revalidatePath } from "next/cache";
import { z } from "zod";

type SessionUser = { id: string; role: string; companyId?: string | null };

async function requireEmailAccess(): Promise<SessionUser> {
  const session = await auth();
  if (!session?.user) throw new Error("Não autenticado.");
  const user = session.user as SessionUser;
  if (user.role !== ROLES.ADMIN && user.role !== ROLES.MANAGER) {
    throw new Error("Sem permissão.");
  }
  return user;
}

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
  const user = await requireEmailAccess();

  const rawCompanyId = String(formData.get("companyId") ?? "").trim();
  if (!rawCompanyId) return { error: "Selecione uma empresa." };

  if (user.role === ROLES.MANAGER && rawCompanyId !== user.companyId) {
    return { error: "Sem permissão para essa empresa." };
  }

  const company = await prisma.company.findUnique({ where: { id: rawCompanyId } });
  if (!company) return { error: "Empresa não encontrada." };

  const companyId = rawCompanyId;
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

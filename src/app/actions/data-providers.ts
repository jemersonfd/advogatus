"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { revalidatePath } from "next/cache";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/crypto";

type SessionUser = { id: string; role: string; companyId?: string | null };

async function requireAdminOrManager(): Promise<SessionUser> {
  const session = await auth();
  if (!session?.user) throw new Error("Não autenticado.");
  const user = session.user as SessionUser;
  if (user.role !== ROLES.ADMIN && user.role !== ROLES.MANAGER) {
    throw new Error("Sem permissão.");
  }
  return user;
}

async function resolveCompanyId(user: SessionUser, raw: string | null): Promise<string> {
  if (user.role === ROLES.ADMIN) {
    if (!raw) throw new Error("Selecione um escritório.");
    const exists = await prisma.company.findUnique({ where: { id: raw }, select: { id: true } });
    if (!exists) throw new Error("Escritório não encontrado.");
    return raw;
  }
  if (!user.companyId) throw new Error("Sua conta não está vinculada a um escritório.");
  return user.companyId;
}

const REVALIDATE = "/dashboard/configuracoes/provedores";

/* ─────────── Judit ─────────── */

export type ProviderKeyState = { error?: string; success?: boolean };

export async function saveJuditKey(
  _prev: ProviderKeyState | undefined,
  formData: FormData
): Promise<ProviderKeyState> {
  try {
    const user = await requireAdminOrManager();
    const companyId = await resolveCompanyId(
      user,
      String(formData.get("companyId") ?? "").trim() || null
    );
    const action = String(formData.get("action") ?? "save");

    if (action === "clear") {
      await prisma.company.update({ where: { id: companyId }, data: { juditApiKey: null } });
      revalidatePath(REVALIDATE);
      return { success: true };
    }

    const key = String(formData.get("apiKey") ?? "").trim();
    if (!key) return { error: "Informe o token da API Judit." };
    if (key.length < 8) return { error: "Token inválido (muito curto)." };

    await prisma.company.update({
      where: { id: companyId },
      data: { juditApiKey: encryptSecret(key) },
    });
    revalidatePath(REVALIDATE);
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Erro ao salvar." };
  }
}

export async function getMaskedJuditKey(companyId: string): Promise<string | null> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { juditApiKey: true },
  });
  if (!company?.juditApiKey) return null;
  try {
    return maskSecret(decryptSecret(company.juditApiKey));
  } catch {
    return "(token inválido — refaça o cadastro)";
  }
}

/* ─────────── Provedor padrão ─────────── */

export type SetDefaultState = { error?: string; success?: boolean };

export async function setDefaultDataProvider(
  _prev: SetDefaultState | undefined,
  formData: FormData
): Promise<SetDefaultState> {
  try {
    const user = await requireAdminOrManager();
    const companyId = await resolveCompanyId(
      user,
      String(formData.get("companyId") ?? "").trim() || null
    );
    const provider = String(formData.get("provider") ?? "").trim();
    const allowed = ["DATAJUD", "JUDIT"];
    if (!allowed.includes(provider)) return { error: "Provedor inválido." };

    await prisma.company.update({
      where: { id: companyId },
      data: { defaultDataProvider: provider },
    });
    revalidatePath(REVALIDATE);
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Erro ao salvar." };
  }
}

/* ─────────── Leitura composta ─────────── */

export type ProviderSnapshot = {
  defaultDataProvider: string;
  maskedDatajudKey: string | null;
  maskedJuditKey: string | null;
  fallbackDatajudEnv: boolean;
};

export async function getProviderSnapshot(companyId: string): Promise<ProviderSnapshot> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { datajudApiKey: true, juditApiKey: true, defaultDataProvider: true },
  });

  const decodeOrNull = (enc: string | null) => {
    if (!enc) return null;
    try { return maskSecret(decryptSecret(enc)); } catch { return "(inválido)"; }
  };

  return {
    defaultDataProvider: company?.defaultDataProvider ?? "DATAJUD",
    maskedDatajudKey: decodeOrNull(company?.datajudApiKey ?? null),
    maskedJuditKey: decodeOrNull(company?.juditApiKey ?? null),
    fallbackDatajudEnv: !!process.env.DATAJUD_API_KEY_DEFAULT,
  };
}

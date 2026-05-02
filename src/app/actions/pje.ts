"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { revalidatePath } from "next/cache";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/crypto";

type SessionUser = { id: string; role: string; companyId?: string | null };

async function requireConfigAccess(): Promise<SessionUser> {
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
    const exists = await prisma.company.findUnique({
      where: { id: raw },
      select: { id: true },
    });
    if (!exists) throw new Error("Escritório não encontrado.");
    return raw;
  }
  if (!user.companyId) throw new Error("Sua conta não está vinculada a um escritório.");
  return user.companyId;
}

/* ─────────── Configurações: chave DataJud ─────────── */

export type DatajudKeyState = { error?: string; success?: boolean };

export async function saveDatajudKey(
  _prev: DatajudKeyState | undefined,
  formData: FormData
): Promise<DatajudKeyState> {
  try {
    const user = await requireConfigAccess();
    const companyId = await resolveCompanyId(
      user,
      String(formData.get("companyId") ?? "").trim() || null
    );
    const action = String(formData.get("action") ?? "save");

    if (action === "clear") {
      await prisma.company.update({
        where: { id: companyId },
        data: { datajudApiKey: null },
      });
      revalidatePath("/dashboard/configuracoes/pje");
      return { success: true };
    }

    const key = String(formData.get("apiKey") ?? "").trim();
    if (!key) return { error: "Informe a chave da API DataJud." };
    if (key.length < 16) return { error: "Chave inválida (muito curta)." };

    const enc = encryptSecret(key);
    await prisma.company.update({
      where: { id: companyId },
      data: { datajudApiKey: enc },
    });
    revalidatePath("/dashboard/configuracoes/pje");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Erro ao salvar." };
  }
}

/** Retorna chave mascarada (apenas se já estiver salva). */
export async function getMaskedDatajudKey(companyId: string): Promise<string | null> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { datajudApiKey: true },
  });
  if (!company?.datajudApiKey) return null;
  try {
    return maskSecret(decryptSecret(company.datajudApiKey));
  } catch {
    return "(chave inválida — refaça o cadastro)";
  }
}

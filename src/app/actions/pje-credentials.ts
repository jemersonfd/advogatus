"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { decryptSecret } from "@/lib/crypto";
import { deleteJuditVaultCredential, saveJuditVaultCredential } from "@/lib/judit";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";

const PATH = "/dashboard/configuracoes/credenciais";
type SessionUser = { id: string; role: string; companyId?: string | null };
export type PjeCredentialState = { error?: string; success?: boolean };

async function sessionUser() {
  const session = await auth();
  if (!session?.user) throw new Error("Não autenticado.");
  return session.user as SessionUser;
}

function hint(value: string) {
  const compact = value.replace(/\s+/g, "");
  if (compact.length <= 4) return "••••";
  return `${compact.slice(0, 2)}${"•".repeat(Math.min(6, Math.max(2, compact.length - 4)))}${compact.slice(-2)}`;
}

async function authorizeTarget(user: SessionUser, companyIdRaw: string, targetId: string) {
  if (![ROLES.ADMIN, ROLES.MANAGER, ROLES.USER].includes(user.role as "ADMIN" | "MANAGER" | "USER")) {
    throw new Error("Sem permissão.");
  }
  const companyId = companyIdRaw.trim();
  if (!companyId) throw new Error("Escritório inválido.");
  if (user.role !== ROLES.ADMIN && user.companyId !== companyId) throw new Error("Sem permissão.");
  if (user.role === ROLES.USER && targetId !== user.id) throw new Error("Sem permissão.");
  if (user.role === ROLES.CLIENT) throw new Error("Sem permissão.");
  const target = await prisma.user.findUnique({
    where: { id: targetId },
    select: { id: true, companyId: true, role: true },
  });
  if (!target || target.companyId !== companyId) throw new Error("Advogado não encontrado.");
  if (user.role === ROLES.MANAGER && ![ROLES.MANAGER, ROLES.USER].includes(target.role as "MANAGER" | "USER")) {
    throw new Error("Sem permissão.");
  }
  if (user.role === ROLES.ADMIN && ![ROLES.MANAGER, ROLES.USER].includes(target.role as "MANAGER" | "USER")) {
    throw new Error("Este usuário não pode ter credencial PJe.");
  }
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { juditApiKey: true } });
  if (!company?.juditApiKey) throw new Error("Configure primeiro a chave da API Judit para este escritório.");
  let apiKey: string;
  try { apiKey = decryptSecret(company.juditApiKey); } catch { throw new Error("A chave da API Judit está inválida."); }
  return { companyId, target, apiKey };
}

export async function savePjeCredential(
  _prev: PjeCredentialState | undefined,
  formData: FormData
): Promise<PjeCredentialState> {
  try {
    const actor = await sessionUser();
    const userId = String(formData.get("userId") ?? "").trim();
    const login = String(formData.get("login") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    if (!userId || !login || !password) return { error: "Informe login e senha." };
    if (login.length < 3 || password.length < 1) return { error: "Login ou senha inválidos." };
    const { companyId, apiKey } = await authorizeTarget(actor, String(formData.get("companyId") ?? ""), userId);
    const existing = await prisma.pjeCredential.findUnique({ where: { userId }, select: { id: true, customerKey: true } });
    const customerKey = existing?.customerKey ?? randomUUID();
    await prisma.pjeCredential.upsert({
      where: { userId },
      create: { companyId, userId, customerKey, loginHint: hint(login), status: "PENDING", lastError: null },
      update: { companyId, customerKey, loginHint: hint(login), status: "PENDING", lastError: null },
    });
    try {
      await saveJuditVaultCredential({ apiKey, customerKey, username: login, password });
    } catch {
      const message = "O Cofre Judit recusou a credencial. Confira o login e a senha.";
      await prisma.pjeCredential.update({
        where: { userId },
        data: { status: "INVALID", lastError: message },
      });
      throw new Error(message);
    }
    await prisma.pjeCredential.update({
      where: { userId },
      data: { status: "CONFIGURED", lastError: null },
    });
    revalidatePath(PATH);
    return { success: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Não foi possível salvar a credencial." };
  }
}

export async function removePjeCredential(formData: FormData): Promise<PjeCredentialState> {
  try {
    const actor = await sessionUser();
    const userId = String(formData.get("userId") ?? "").trim();
    const { apiKey } = await authorizeTarget(actor, String(formData.get("companyId") ?? ""), userId);
    const credential = await prisma.pjeCredential.findUnique({ where: { userId }, select: { id: true, customerKey: true } });
    if (!credential) return { error: "Credencial não encontrada." };
    await deleteJuditVaultCredential({ apiKey, customerKey: credential.customerKey });
    await prisma.pjeCredential.delete({ where: { id: credential.id } });
    revalidatePath(PATH);
    return { success: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Não foi possível remover a credencial." };
  }
}
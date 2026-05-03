"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { revalidatePath } from "next/cache";
import { encryptSecret } from "@/lib/crypto";
import {
  MNI_PENDING_MESSAGE,
  MNI_TRIBUNAIS,
  type MniAuthType,
  type MniOperationType,
} from "@/lib/mni";

type SessionUser = { id: string; role: string; companyId?: string | null };

async function requireConfigAccess(): Promise<SessionUser> {
  const session = await auth();
  if (!session?.user) throw new Error("Não autenticado.");
  const user = session.user as SessionUser;
  if (user.role !== ROLES.ADMIN && user.role !== ROLES.MANAGER) {
    throw new Error("Sem permissão para alterar integrações.");
  }
  return user;
}

async function requireProcessAccess(processId: string): Promise<{
  user: SessionUser;
  companyId: string;
}> {
  const session = await auth();
  if (!session?.user) throw new Error("Não autenticado.");
  const user = session.user as SessionUser;
  if (user.role === ROLES.CLIENT) throw new Error("Sem permissão.");
  const proc = await prisma.process.findUnique({
    where: { id: processId },
    select: { id: true, companyId: true },
  });
  if (!proc) throw new Error("Processo não encontrado.");
  if (user.role !== ROLES.ADMIN && proc.companyId !== user.companyId) {
    throw new Error("Sem permissão neste processo.");
  }
  return { user, companyId: proc.companyId };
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

/* ─────────── Credenciais MNI ─────────── */

export type MniCredentialState = { error?: string; success?: boolean };

export async function saveMniCredential(
  _prev: MniCredentialState | undefined,
  formData: FormData
): Promise<MniCredentialState> {
  try {
    const user = await requireConfigAccess();
    const companyId = await resolveCompanyId(
      user,
      String(formData.get("companyId") ?? "").trim() || null
    );

    const tribunalAlias = String(formData.get("tribunalAlias") ?? "").trim().toLowerCase();
    if (!tribunalAlias) return { error: "Selecione o tribunal." };
    const meta = MNI_TRIBUNAIS.find((t) => t.alias === tribunalAlias);
    if (!meta) return { error: "Tribunal não suportado para integração MNI." };

    const authTypeRaw = String(formData.get("authType") ?? "CERT_A1").trim().toUpperCase();
    if (authTypeRaw !== "CERT_A1" && authTypeRaw !== "USER_PASS") {
      return { error: "Tipo de autenticação inválido." };
    }
    const authType = authTypeRaw as MniAuthType;

    const endpointUrl = String(formData.get("endpointUrl") ?? "").trim() || null;
    if (endpointUrl && !/^https?:\/\//i.test(endpointUrl)) {
      return { error: "Endpoint deve começar com http:// ou https://." };
    }

    const username = String(formData.get("username") ?? "").trim() || null;
    const password = String(formData.get("password") ?? "").trim();
    const certFileName = String(formData.get("certFileName") ?? "").trim() || null;
    const certFingerprint = String(formData.get("certFingerprint") ?? "").trim() || null;
    const certValidUntilRaw = String(formData.get("certValidUntil") ?? "").trim();
    const certValidUntil = certValidUntilRaw ? new Date(certValidUntilRaw) : null;
    if (certValidUntil && Number.isNaN(certValidUntil.getTime())) {
      return { error: "Data de validade do certificado inválida." };
    }

    if (authType === "USER_PASS" && !username) {
      return { error: "Informe o usuário PJe." };
    }
    if (authType === "CERT_A1" && !certFileName) {
      return { error: "Informe o nome do arquivo de certificado (.pfx)." };
    }

    const existing = await prisma.mniCredential.findUnique({
      where: { companyId_tribunalAlias: { companyId, tribunalAlias } },
      select: { id: true, passwordEnc: true },
    });

    // Senha só é cifrada quando informada; ao editar, manter a anterior se em branco.
    const passwordEnc =
      password.length > 0 ? encryptSecret(password) : existing?.passwordEnc ?? null;

    if (authType === "USER_PASS" && !passwordEnc) {
      return { error: "Informe a senha PJe." };
    }
    if (authType === "CERT_A1" && !passwordEnc && !existing) {
      return { error: "Informe a senha do certificado." };
    }

    const status = "PENDING"; // Será CONFIGURED após handshake real (Fase 2).

    if (existing) {
      await prisma.mniCredential.update({
        where: { id: existing.id },
        data: {
          tribunalLabel: meta.label,
          authType,
          endpointUrl,
          username,
          passwordEnc,
          certFileName,
          certFingerprint,
          certValidUntil,
          status,
          lastError: null,
        },
      });
    } else {
      await prisma.mniCredential.create({
        data: {
          companyId,
          tribunalAlias,
          tribunalLabel: meta.label,
          authType,
          endpointUrl,
          username,
          passwordEnc,
          certFileName,
          certFingerprint,
          certValidUntil,
          status,
        },
      });
    }

    revalidatePath("/dashboard/configuracoes/pje");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Erro ao salvar credencial." };
  }
}

export async function removeMniCredential(formData: FormData): Promise<void> {
  const user = await requireConfigAccess();
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;
  const cred = await prisma.mniCredential.findUnique({
    where: { id },
    select: { companyId: true },
  });
  if (!cred) return;
  if (user.role !== ROLES.ADMIN && cred.companyId !== user.companyId) return;
  await prisma.mniCredential.delete({ where: { id } });
  revalidatePath("/dashboard/configuracoes/pje");
}

/* ─────────── Operações MNI por processo ─────────── */

async function enqueueOperation(opts: {
  processId: string;
  companyId: string;
  performedById: string;
  type: MniOperationType;
  message: string;
  requestJson?: string;
}): Promise<void> {
  const credential = await prisma.mniCredential.findFirst({
    where: { companyId: opts.companyId },
    orderBy: { updatedAt: "desc" },
    select: { id: true },
  });
  await prisma.mniOperation.create({
    data: {
      processId: opts.processId,
      companyId: opts.companyId,
      performedById: opts.performedById,
      credentialId: credential?.id ?? null,
      type: opts.type,
      status: "QUEUED",
      message: opts.message,
      requestJson: opts.requestJson,
    },
  });
}

async function ensureCredentialForProcess(
  processId: string,
  companyId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const proc = await prisma.process.findUnique({
    where: { id: processId },
    select: { tribunalAlias: true, number: true },
  });
  if (!proc?.number) {
    return { ok: false, error: "O processo precisa ter um número CNJ válido para usar o MNI." };
  }
  if (!proc.tribunalAlias) {
    return { ok: false, error: "Tribunal não identificado a partir do número CNJ." };
  }
  const cred = await prisma.mniCredential.findUnique({
    where: { companyId_tribunalAlias: { companyId, tribunalAlias: proc.tribunalAlias } },
    select: { id: true },
  });
  if (!cred) {
    return {
      ok: false,
      error: `Cadastre uma credencial MNI para ${proc.tribunalAlias.toUpperCase()} em Configurações → Integração PJe.`,
    };
  }
  return { ok: true };
}

export type MniActionState = { error?: string; success?: boolean; queued?: boolean };

export async function requestMniFullConsult(
  _prev: MniActionState | undefined,
  formData: FormData
): Promise<MniActionState> {
  try {
    const processId = String(formData.get("processId") ?? "").trim();
    if (!processId) return { error: "Processo inválido." };
    const { user, companyId } = await requireProcessAccess(processId);
    const guard = await ensureCredentialForProcess(processId, companyId);
    if (!guard.ok) return { error: guard.error };

    await enqueueOperation({
      processId,
      companyId,
      performedById: user.id,
      type: "CONSULT_FULL",
      message: MNI_PENDING_MESSAGE,
    });
    revalidatePath(`/dashboard/processos/${processId}`);
    return { success: true, queued: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Falha ao solicitar consulta." };
  }
}

export async function submitMniPetition(
  _prev: MniActionState | undefined,
  formData: FormData
): Promise<MniActionState> {
  try {
    const processId = String(formData.get("processId") ?? "").trim();
    if (!processId) return { error: "Processo inválido." };
    const titulo = String(formData.get("titulo") ?? "").trim();
    const tipo = String(formData.get("tipo") ?? "").trim();
    const conteudo = String(formData.get("conteudo") ?? "").trim();
    if (titulo.length < 3) return { error: "Informe um título para a petição." };
    if (!tipo) return { error: "Selecione o tipo de petição." };
    if (conteudo.length < 10) return { error: "O conteúdo da petição é muito curto." };

    const { user, companyId } = await requireProcessAccess(processId);
    const guard = await ensureCredentialForProcess(processId, companyId);
    if (!guard.ok) return { error: guard.error };

    await enqueueOperation({
      processId,
      companyId,
      performedById: user.id,
      type: "PETITION",
      message: `Petição "${titulo}" (${tipo}). ${MNI_PENDING_MESSAGE}`,
      requestJson: JSON.stringify({ titulo, tipo, tamanhoConteudo: conteudo.length }),
    });
    revalidatePath(`/dashboard/processos/${processId}`);
    return { success: true, queued: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Falha ao protocolar petição." };
  }
}

export async function attachMniDocument(
  _prev: MniActionState | undefined,
  formData: FormData
): Promise<MniActionState> {
  try {
    const processId = String(formData.get("processId") ?? "").trim();
    if (!processId) return { error: "Processo inválido." };
    const fileName = String(formData.get("fileName") ?? "").trim();
    const tipoDoc = String(formData.get("tipoDoc") ?? "").trim();
    if (!fileName) return { error: "Informe o nome do documento a juntar." };
    if (!tipoDoc) return { error: "Selecione o tipo de documento." };

    const { user, companyId } = await requireProcessAccess(processId);
    const guard = await ensureCredentialForProcess(processId, companyId);
    if (!guard.ok) return { error: guard.error };

    await enqueueOperation({
      processId,
      companyId,
      performedById: user.id,
      type: "ATTACH",
      message: `Juntada de "${fileName}" (${tipoDoc}). ${MNI_PENDING_MESSAGE}`,
      requestJson: JSON.stringify({ fileName, tipoDoc }),
    });
    revalidatePath(`/dashboard/processos/${processId}`);
    return { success: true, queued: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Falha ao registrar juntada." };
  }
}

export async function fetchMniIntimations(formData: FormData): Promise<void> {
  const processId = String(formData.get("processId") ?? "").trim();
  if (!processId) return;
  const { user, companyId } = await requireProcessAccess(processId);
  const guard = await ensureCredentialForProcess(processId, companyId);
  if (!guard.ok) {
    await prisma.mniOperation.create({
      data: {
        processId,
        companyId,
        performedById: user.id,
        type: "FETCH_INTIMATIONS",
        status: "FAILED",
        message: guard.error,
        completedAt: new Date(),
      },
    });
    revalidatePath(`/dashboard/processos/${processId}`);
    return;
  }
  await enqueueOperation({
    processId,
    companyId,
    performedById: user.id,
    type: "FETCH_INTIMATIONS",
    message: MNI_PENDING_MESSAGE,
  });
  revalidatePath(`/dashboard/processos/${processId}`);
}

export async function acknowledgeMniIntimation(formData: FormData): Promise<void> {
  const intimationId = String(formData.get("intimationId") ?? "").trim();
  if (!intimationId) return;
  const intim = await prisma.mniIntimation.findUnique({
    where: { id: intimationId },
    select: { id: true, processId: true, companyId: true, status: true },
  });
  if (!intim) return;
  const { user } = await requireProcessAccess(intim.processId);
  const now = new Date();
  await prisma.mniIntimation.update({
    where: { id: intim.id },
    data: {
      status: "ACKNOWLEDGED",
      acknowledgedAt: now,
      readAt: intim.status === "PENDING" ? now : undefined,
    },
  });
  await prisma.mniOperation.create({
    data: {
      processId: intim.processId,
      companyId: intim.companyId,
      performedById: user.id,
      type: "ACK_INTIMATION",
      status: "QUEUED",
      message: `Ciência registrada localmente. ${MNI_PENDING_MESSAGE}`,
    },
  });
  revalidatePath(`/dashboard/processos/${intim.processId}`);
}

export async function markMniIntimationRead(formData: FormData): Promise<void> {
  const intimationId = String(formData.get("intimationId") ?? "").trim();
  if (!intimationId) return;
  const intim = await prisma.mniIntimation.findUnique({
    where: { id: intimationId },
    select: { id: true, processId: true, status: true },
  });
  if (!intim) return;
  await requireProcessAccess(intim.processId);
  if (intim.status === "PENDING") {
    await prisma.mniIntimation.update({
      where: { id: intim.id },
      data: { status: "READ", readAt: new Date() },
    });
    revalidatePath(`/dashboard/processos/${intim.processId}`);
  }
}

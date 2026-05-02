"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { revalidatePath } from "next/cache";
import {
  decryptSecret,
  encryptSecret,
  maskSecret,
} from "@/lib/crypto";
import {
  fetchDatajudByCnj,
  parseCnj,
  resolveApiKey,
  type CnjParts,
  type DatajudHit,
} from "@/lib/datajud";
import { sendCompanyEmail } from "@/lib/email";
import crypto from "node:crypto";

type SessionUser = { id: string; role: string; companyId?: string | null };

/* ─────────── Permissões ─────────── */

async function requirePjeAccess(): Promise<SessionUser> {
  const session = await auth();
  if (!session?.user) throw new Error("Não autenticado.");
  const user = session.user as SessionUser;
  if (
    user.role !== ROLES.ADMIN &&
    user.role !== ROLES.MANAGER &&
    user.role !== ROLES.USER
  ) {
    throw new Error("Sem permissão.");
  }
  return user;
}

async function requireConfigAccess(): Promise<SessionUser> {
  const session = await auth();
  if (!session?.user) throw new Error("Não autenticado.");
  const user = session.user as SessionUser;
  if (user.role !== ROLES.ADMIN && user.role !== ROLES.MANAGER) {
    throw new Error("Sem permissão.");
  }
  return user;
}

/** Resolve o companyId a usar dado o usuário e um id opcional do form. */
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

/* ─────────── Processos PJe: criar/excluir ─────────── */

export type PjeFormState = { error?: string; success?: boolean; processId?: string };

export async function addPjeProcess(
  _prev: PjeFormState | undefined,
  formData: FormData
): Promise<PjeFormState> {
  try {
    const user = await requirePjeAccess();

    const companyIdInput = String(formData.get("companyId") ?? "").trim() || null;
    const companyId =
      user.role === ROLES.ADMIN
        ? await resolveCompanyId(user, companyIdInput)
        : (user.companyId ?? "");
    if (!companyId) throw new Error("Sua conta não está vinculada a um escritório.");

    const numeroRaw = String(formData.get("numero") ?? "").trim();
    const cnj = parseCnj(numeroRaw);
    if (!cnj) {
      return {
        error:
          "Número CNJ inválido ou tribunal não suportado pela API DataJud.",
      };
    }

    const clientId = String(formData.get("clientId") ?? "").trim() || null;
    if (clientId) {
      const c = await prisma.user.findFirst({
        where: { id: clientId, companyId, role: ROLES.CLIENT },
        select: { id: true },
      });
      if (!c) return { error: "Cliente inválido." };
    }

    const assigneeIds = formData
      .getAll("assignees")
      .map((v) => String(v))
      .filter(Boolean);
    if (assigneeIds.length > 0) {
      const found = await prisma.user.count({
        where: {
          id: { in: assigneeIds },
          companyId,
          role: { in: [ROLES.ADMIN, ROLES.MANAGER, ROLES.USER] },
        },
      });
      if (found !== assigneeIds.length) return { error: "Responsável inválido." };
    }

    const created = await prisma.pjeProcess.create({
      data: {
        companyId,
        numeroCnj: cnj.numeroCnj,
        tribunalAlias: cnj.alias,
        tribunalLabel: cnj.tribunalLabel,
        clientId,
        createdById: user.id,
        assignees: {
          create: assigneeIds.map((uid) => ({ userId: uid })),
        },
      },
    });

    // Tenta sincronizar imediatamente (best-effort).
    try {
      await runSyncForProcess(created.id);
    } catch (err) {
      console.error("[pje] sync inicial falhou", err);
    }

    revalidatePath("/dashboard/processos-pje");
    return { success: true, processId: created.id };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Erro ao adicionar." };
  }
}

/**
 * Marca/desmarca uma movimentação como visível ao cliente vinculado ao
 * processo PJe. Restrito a membros do escritório dono do processo
 * (ADMIN/MANAGER/USER); CLIENT nunca pode chamar.
 */
export async function toggleMovementVisibility(formData: FormData): Promise<void> {
  const user = await requirePjeAccess();
  const movementId = String(formData.get("movementId") ?? "");
  const visible = String(formData.get("visible") ?? "") === "1";
  if (!movementId) return;

  const mov = await prisma.pjeMovement.findUnique({
    where: { id: movementId },
    select: { pjeProcessId: true, pjeProcess: { select: { companyId: true, id: true } } },
  });
  if (!mov) return;
  if (user.role !== "ADMIN" && mov.pjeProcess.companyId !== user.companyId) return;

  await prisma.pjeMovement.update({
    where: { id: movementId },
    data: { visibleToClient: visible },
  });
  revalidatePath(`/dashboard/processos-pje/${mov.pjeProcess.id}`);
}

export async function deletePjeProcess(formData: FormData): Promise<void> {
  const user = await requirePjeAccess();
  const id = String(formData.get("id") ?? "").trim();
  if (!id) throw new Error("ID inválido.");

  const where =
    user.role === ROLES.ADMIN
      ? { id }
      : { id, companyId: user.companyId ?? "__none__" };
  const proc = await prisma.pjeProcess.findFirst({ where, select: { id: true } });
  if (!proc) throw new Error("Processo não encontrado.");

  await prisma.pjeProcess.delete({ where: { id: proc.id } });
  revalidatePath("/dashboard/processos-pje");
}

export async function updatePjeProcessLinks(formData: FormData): Promise<void> {
  const user = await requirePjeAccess();
  const id = String(formData.get("id") ?? "").trim();
  if (!id) throw new Error("ID inválido.");
  const where =
    user.role === ROLES.ADMIN
      ? { id }
      : { id, companyId: user.companyId ?? "__none__" };
  const proc = await prisma.pjeProcess.findFirst({
    where,
    select: { id: true, companyId: true },
  });
  if (!proc) throw new Error("Processo não encontrado.");

  const clientId = String(formData.get("clientId") ?? "").trim() || null;
  const assigneeIds = formData.getAll("assignees").map((v) => String(v)).filter(Boolean);

  if (clientId) {
    const c = await prisma.user.findFirst({
      where: { id: clientId, companyId: proc.companyId, role: ROLES.CLIENT },
      select: { id: true },
    });
    if (!c) throw new Error("Cliente inválido.");
  }
  if (assigneeIds.length > 0) {
    const found = await prisma.user.count({
      where: {
        id: { in: assigneeIds },
        companyId: proc.companyId,
        role: { in: [ROLES.ADMIN, ROLES.MANAGER, ROLES.USER] },
      },
    });
    if (found !== assigneeIds.length) throw new Error("Responsável inválido.");
  }

  await prisma.$transaction([
    prisma.pjeProcess.update({
      where: { id: proc.id },
      data: { clientId },
    }),
    prisma.pjeProcessAssignee.deleteMany({ where: { pjeProcessId: proc.id } }),
    ...(assigneeIds.length > 0
      ? [
          prisma.pjeProcessAssignee.createMany({
            data: assigneeIds.map((uid) => ({ pjeProcessId: proc.id, userId: uid })),
          }),
        ]
      : []),
  ]);

  revalidatePath(`/dashboard/processos-pje/${proc.id}`);
  revalidatePath("/dashboard/processos-pje");
}

/* ─────────── Sincronização ─────────── */

function hashMovement(codigo: number | null | undefined, nome: string, dataHora: Date): string {
  const h = crypto.createHash("sha256");
  h.update(String(codigo ?? ""));
  h.update("|");
  h.update(nome);
  h.update("|");
  h.update(dataHora.toISOString());
  return h.digest("hex");
}

/** Decifra a chave da empresa (se houver) ou retorna null. */
async function getCompanyKey(companyId: string): Promise<string | null> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { datajudApiKey: true },
  });
  if (!company?.datajudApiKey) return null;
  try {
    return decryptSecret(company.datajudApiKey);
  } catch (err) {
    console.error("[pje] falha ao decifrar chave da empresa", err);
    return null;
  }
}

/**
 * Sincroniza UM processo com o DataJud. Insere movimentações novas, atualiza
 * a capa cacheada e cria notificações para os responsáveis e cliente
 * vinculado quando há novidades. NÃO lança em caso de erro do DataJud —
 * apenas registra `lastSyncError` no próprio registro.
 */
export async function runSyncForProcess(processId: string): Promise<{
  ok: boolean;
  newMovements: number;
  error?: string;
}> {
  const proc = await prisma.pjeProcess.findUnique({
    where: { id: processId },
    include: {
      assignees: { select: { userId: true } },
    },
  });
  if (!proc) return { ok: false, newMovements: 0, error: "Processo não encontrado." };

  const cnj = parseCnj(proc.numeroCnj);
  if (!cnj) {
    await prisma.pjeProcess.update({
      where: { id: proc.id },
      data: {
        lastSyncError: "Número CNJ inválido — não é possível consultar o DataJud.",
        nextSyncAt: nextWindow(new Date()),
      },
    });
    return { ok: false, newMovements: 0, error: "CNJ inválido" };
  }

  const companyKey = await getCompanyKey(proc.companyId);
  const apiKey = resolveApiKey({ fromCompany: companyKey });
  if (!apiKey) {
    const msg =
      "Chave da API DataJud não configurada. Configure em Configurações → Integração PJe ou defina DATAJUD_API_KEY_DEFAULT no servidor.";
    await prisma.pjeProcess.update({
      where: { id: proc.id },
      data: { lastSyncError: msg, nextSyncAt: nextWindow(new Date()) },
    });
    return { ok: false, newMovements: 0, error: msg };
  }

  let result;
  try {
    result = await fetchDatajudByCnj({ cnj, apiKey, size: 1 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao consultar DataJud";
    await prisma.pjeProcess.update({
      where: { id: proc.id },
      data: { lastSyncError: msg.slice(0, 400), nextSyncAt: nextWindow(new Date()) },
    });
    return { ok: false, newMovements: 0, error: msg };
  }

  const hit: DatajudHit | undefined = result.hits[0];
  if (!hit) {
    await prisma.pjeProcess.update({
      where: { id: proc.id },
      data: {
        lastSyncError: "Processo não encontrado na base do DataJud para este tribunal.",
        lastSyncedAt: new Date(),
        nextSyncAt: nextWindow(new Date()),
      },
    });
    return { ok: false, newMovements: 0, error: "Não encontrado" };
  }

  const movimentos = (hit.movimentos ?? [])
    .filter((m) => m.dataHora && m.nome)
    .map((m) => ({
      codigo: m.codigo ?? null,
      nome: String(m.nome).slice(0, 500),
      dataHora: new Date(m.dataHora!),
    }))
    .filter((m) => !Number.isNaN(m.dataHora.getTime()));

  const newRows = movimentos.map((m) => ({
    pjeProcessId: proc.id,
    codigo: m.codigo,
    nome: m.nome,
    dataHora: m.dataHora,
    contentHash: hashMovement(m.codigo, m.nome, m.dataHora),
  }));

  // Quais hashes já existem?
  const hashes = newRows.map((r) => r.contentHash);
  const existing = hashes.length
    ? await prisma.pjeMovement.findMany({
        where: { pjeProcessId: proc.id, contentHash: { in: hashes } },
        select: { contentHash: true },
      })
    : [];
  const existingSet = new Set(existing.map((e) => e.contentHash));
  const toInsert = newRows.filter((r) => !existingSet.has(r.contentHash));

  await prisma.$transaction([
    ...(toInsert.length > 0
      ? [prisma.pjeMovement.createMany({ data: toInsert, skipDuplicates: true })]
      : []),
    prisma.pjeProcess.update({
      where: { id: proc.id },
      data: {
        classe: hit.classe?.nome ?? null,
        assuntos:
          (hit.assuntos ?? [])
            .map((a) => a?.nome)
            .filter(Boolean)
            .join(" · ") || null,
        orgaoJulgador: hit.orgaoJulgador?.nome ?? null,
        grau: hit.grau ?? null,
        formato: hit.formato?.nome ?? null,
        sistema: hit.sistema?.nome ?? null,
        nivelSigilo: hit.nivelSigilo ?? null,
        dataAjuizamento: hit.dataAjuizamento ? new Date(hit.dataAjuizamento) : null,
        lastSyncedAt: new Date(),
        lastSyncError: null,
        nextSyncAt: nextWindow(new Date()),
      },
    }),
  ]);

  if (toInsert.length > 0) {
    await notifyMovements(proc.id, toInsert.length);
  }

  return { ok: true, newMovements: toInsert.length };
}

/**
 * Notifica os responsáveis e o cliente vinculado sobre novas movimentações.
 * Falhas silenciosas — não bloqueiam a sincronização.
 */
async function notifyMovements(processId: string, count: number): Promise<void> {
  try {
    const proc = await prisma.pjeProcess.findUnique({
      where: { id: processId },
      include: {
        assignees: { select: { userId: true } },
        company: { select: { id: true, name: true } },
      },
    });
    if (!proc) return;

    const recipients = new Set<string>();
    for (const a of proc.assignees) recipients.add(a.userId);
    if (proc.clientId) recipients.add(proc.clientId);
    if (recipients.size === 0) return;

    const title = `Nova movimentação no processo ${proc.numeroCnj}`;
    const message =
      count === 1
        ? "Foi registrada 1 nova movimentação no DataJud."
        : `Foram registradas ${count} novas movimentações no DataJud.`;
    const link = `/dashboard/processos-pje/${proc.id}`;

    await prisma.notification
      .createMany({
        data: Array.from(recipients).map((uid) => ({
          userId: uid,
          type: "PJE_MOVEMENT",
          title,
          message,
          link,
        })),
        skipDuplicates: true,
      })
      .catch((err) => console.error("[pje] notifications failed", err));

    // E-mail best-effort para TODOS os destinatários (responsáveis +
    // cliente vinculado). NÃO filtramos por `User.notificationsEnabled`
    // porque esse flag default `false` e foi pensado para outras notas;
    // movimentação processual é informação operacional crítica e o
    // requisito da Fase 1 exige envio sempre que houver novidade.
    const emailRecipients = await prisma.user.findMany({
      where: {
        id: { in: Array.from(recipients) },
        email: { not: null },
      },
      select: { id: true, email: true, name: true },
    });

    if (emailRecipients.length > 0) {
      const html = `<p>Olá!</p><p>${message}</p><p>Processo: <strong>${proc.numeroCnj}</strong> (${proc.tribunalLabel}).</p><p>Acesse o portal do escritório para ver os detalhes.</p>`;
      const text = `${message} Processo ${proc.numeroCnj} (${proc.tribunalLabel}).`;

      await Promise.all(
        emailRecipients.map(async (u) => {
          if (!u.email) return;
          try {
            await sendCompanyEmail({
              companyId: proc.companyId,
              to: u.email,
              subject: title,
              html,
              text,
            });
          } catch (err) {
            console.error(`[pje] e-mail para ${u.id} falhou`, err);
          }
        })
      );
    }
  } catch (err) {
    console.error("[pje] notifyMovements falhou", err);
  }
}

/* ─────────── Janela de execução do cron ─────────── */

/**
 * Marca o instante mínimo da próxima sincronização para evitar consultas
 * redundantes ao DataJud. A cadência alvo é de 2 horas: o cron processa
 * apenas registros cujo `nextSyncAt` esteja vencido e respeita uma
 * **janela de silêncio** entre 22h e 06h (America/Sao_Paulo) durante a
 * qual nada é consultado. Esta função apenas reagenda — o gate de
 * silêncio é aplicado pelo próprio endpoint do cron.
 */
function nextWindow(now: Date): Date {
  return new Date(now.getTime() + 2 * 60 * 60 * 1000);
}


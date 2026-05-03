"use server";

import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseCnj } from "@/lib/datajud";
import { runDatajudSyncForProcess } from "@/lib/datajud-sync";

const REVALIDATE_LIST = "/dashboard/processos";

/** Best-effort: dispara uma sincronização DataJud sem bloquear a request. */
function fireAndForgetDatajudSync(processId: string): void {
  // Não aguardamos — a primeira sync pode demorar 1–3s e não queremos
  // travar o create/update. Erros são apenas logados.
  void runDatajudSyncForProcess(processId).catch((err) => {
    console.error("[processes] auto-sync DataJud falhou", err);
  });
}

/* ── Permission helpers ── */

async function requireMgr(companyId: string) {
  const session = await requireSession();
  const { role, companyId: userCompanyId } = session.user;
  if (role !== ROLES.ADMIN && role !== ROLES.MANAGER && role !== ROLES.USER) {
    throw new Error("Sem permissão");
  }
  if ((role === ROLES.MANAGER || role === ROLES.USER) && userCompanyId !== companyId) {
    throw new Error("Sem permissão para este escritório");
  }
  return session;
}

async function validateProcessFKs(
  companyId: string,
  clientId?: string,
  assigneeIds?: string[],
) {
  if (clientId) {
    const client = await prisma.user.findFirst({
      where: { id: clientId, companyId, role: ROLES.CLIENT },
      select: { id: true },
    });
    if (!client) throw new Error("Cliente inválido ou não pertence a este escritório");
  }
  if (assigneeIds && assigneeIds.length > 0) {
    const found = await prisma.user.findMany({
      where: { id: { in: assigneeIds }, companyId, role: { not: ROLES.CLIENT } },
      select: { id: true },
    });
    if (found.length !== assigneeIds.length) {
      throw new Error("Um ou mais responsáveis inválidos ou não pertencem a este escritório");
    }
  }
}

/* ── Helpers ── */

function parseMoney(raw: FormDataEntryValue | null): number | null {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  // Strip currency symbols / spaces, keep digits, commas, dots
  const cleaned = s.replace(/[^\d,.]/g, "");
  const commaIdx = cleaned.lastIndexOf(",");
  const dotIdx = cleaned.lastIndexOf(".");
  let normalized: string;
  if (commaIdx > dotIdx) {
    // pt-BR format: "1.234,56" or "1234,56" — dots are thousands separators
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else {
    // en-US format or plain integer: "1,234.56" or "1234.56"
    normalized = cleaned.replace(/,/g, "");
  }
  const num = parseFloat(normalized);
  return isNaN(num) ? null : num;
}

/* ── Zod schemas ── */

const processSchema = z.object({
  title: z.string().min(2, "Título deve ter ao menos 2 caracteres"),
  number: z.string().trim().min(1, "Número do processo é obrigatório"),
  description: z.string().optional(),
  status: z.enum(["ACTIVE", "CLOSED", "ARCHIVED"]).default("ACTIVE"),
  clientId: z.string().min(1).optional(),
  legalArea: z.string().optional(),
  phase: z.string().optional(),
  risk: z.string().optional(),
  tribunal: z.string().optional(),
  vara: z.string().optional(),
});

type PartyInput = { pole: "ACTIVE" | "PASSIVE"; name: string; document: string | null };

function parsePartiesFromForm(formData: FormData): PartyInput[] {
  const parseList = (raw: FormDataEntryValue | null, pole: "ACTIVE" | "PASSIVE"): PartyInput[] => {
    // Campo ausente => sem partes informadas (lista vazia legítima).
    if (raw === null) return [];
    const text = String(raw).trim();
    if (text === "") return [];
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      // Payload presente mas inválido => não silencia (evita wipe acidental).
      throw new Error("Formato inválido para partes do processo");
    }
    if (!Array.isArray(parsed)) {
      throw new Error("Formato inválido para partes do processo (esperado array)");
    }
    return parsed
      .map((p, idx) => {
        if (typeof p !== "object" || p === null) {
          throw new Error(`Parte #${idx + 1}: formato inválido`);
        }
        const rec = p as Record<string, unknown>;
        const name = typeof rec.name === "string" ? rec.name.trim() : "";
        const doc = typeof rec.document === "string" ? rec.document.trim() : "";
        return { pole, name, document: doc.length > 0 ? doc : null };
      })
      .filter((p) => p.name.length > 0);
  };
  return [
    ...parseList(formData.get("partiesActiveJson"), "ACTIVE"),
    ...parseList(formData.get("partiesPassiveJson"), "PASSIVE"),
  ];
}

const stepSchema = z.object({
  title: z.string().min(2, "Título deve ter ao menos 2 caracteres"),
  description: z.string().optional(),
  occurredAt: z.string().refine((v) => !isNaN(new Date(v).getTime()), "Data inválida"),
  visibleToClient: z.boolean().default(false),
});

/* ── Process CRUD ── */

export async function createProcess(formData: FormData) {
  const companyId = String(formData.get("companyId") ?? "");
  if (!companyId) throw new Error("Escritório inválido");

  await requireMgr(companyId);

  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } });
  if (!company) throw new Error("Escritório não encontrado");

  const parsed = processSchema.safeParse({
    title: formData.get("title"),
    number: formData.get("number") || undefined,
    description: formData.get("description") || undefined,
    status: formData.get("status") || "ACTIVE",
    clientId: formData.get("clientId") || undefined,
    legalArea: formData.get("legalArea") || undefined,
    phase: formData.get("phase") || undefined,
    risk: formData.get("risk") || undefined,
    tribunal: formData.get("tribunal") || undefined,
    vara: formData.get("vara") || undefined,
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  const caseValue = parseMoney(formData.get("caseValue"));
  const caseValueVisible = formData.get("caseValueVisible") === "on";
  const judgmentValue = parseMoney(formData.get("judgmentValue"));
  const parties = parsePartiesFromForm(formData);

  const assigneeIds = formData.getAll("assigneeIds").map(String).filter(Boolean);
  await validateProcessFKs(companyId, data.clientId, assigneeIds);

  // Se o número for um CNJ válido, calculamos o alias DataJud para
  // habilitar a sincronização automática deste processo no cron.
  const cnj = data.number ? parseCnj(data.number) : null;

  const created = await prisma.process.create({
    data: {
      title: data.title,
      number: data.number ?? null,
      description: data.description ?? null,
      status: data.status,
      companyId,
      clientId: data.clientId ?? null,
      legalArea: data.legalArea ?? null,
      caseValue: caseValue,
      caseValueVisible,
      phase: data.phase ?? null,
      risk: data.risk ?? null,
      judgmentValue: judgmentValue,
      tribunal: data.tribunal ?? (cnj?.tribunalLabel ?? null),
      vara: data.vara ?? null,
      tribunalAlias: cnj?.alias ?? null,
      assignees: assigneeIds.length > 0
        ? { create: assigneeIds.map((userId) => ({ userId })) }
        : undefined,
      parties: parties.length > 0
        ? { create: parties.map((p, idx) => ({ pole: p.pole, name: p.name, document: p.document, sortOrder: idx })) }
        : undefined,
    },
    select: { id: true },
  });
  if (cnj) fireAndForgetDatajudSync(created.id);
  revalidatePath(REVALIDATE_LIST);
}

export async function updateProcess(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Processo inválido");

  const existing = await prisma.process.findUnique({ where: { id } });
  if (!existing) throw new Error("Processo não encontrado");

  const session = await requireMgr(existing.companyId);

  let targetCompanyId = existing.companyId;
  const incomingCompanyId = String(formData.get("companyId") ?? "");
  if (incomingCompanyId && incomingCompanyId !== existing.companyId) {
    if (session.user.role !== ROLES.ADMIN) {
      throw new Error("Somente Admin pode transferir processos entre escritórios");
    }
    const newCompany = await prisma.company.findUnique({ where: { id: incomingCompanyId }, select: { id: true } });
    if (!newCompany) throw new Error("Escritório de destino não encontrado");
    targetCompanyId = incomingCompanyId;
  }

  const parsed = processSchema.safeParse({
    title: formData.get("title"),
    number: formData.get("number") || undefined,
    description: formData.get("description") || undefined,
    status: formData.get("status") || "ACTIVE",
    clientId: formData.get("clientId") || undefined,
    legalArea: formData.get("legalArea") || undefined,
    phase: formData.get("phase") || undefined,
    risk: formData.get("risk") || undefined,
    tribunal: formData.get("tribunal") || undefined,
    vara: formData.get("vara") || undefined,
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  const caseValue = parseMoney(formData.get("caseValue"));
  const caseValueVisible = formData.get("caseValueVisible") === "on";
  const judgmentValue = parseMoney(formData.get("judgmentValue"));
  const parties = parsePartiesFromForm(formData);

  const assigneeIds = formData.getAll("assigneeIds").map(String).filter(Boolean);
  await validateProcessFKs(targetCompanyId, data.clientId, assigneeIds);

  const cnj = data.number ? parseCnj(data.number) : null;
  const numberChanged = (data.number ?? null) !== existing.number;
  const aliasChanged = (cnj?.alias ?? null) !== existing.tribunalAlias;

  await prisma.process.update({
    where: { id },
    data: {
      title: data.title,
      number: data.number ?? null,
      description: data.description ?? null,
      status: data.status,
      companyId: targetCompanyId,
      clientId: data.clientId ?? null,
      legalArea: data.legalArea ?? null,
      caseValue: caseValue,
      caseValueVisible,
      phase: data.phase ?? null,
      risk: data.risk ?? null,
      judgmentValue: judgmentValue,
      tribunal: data.tribunal ?? (cnj?.tribunalLabel ?? null),
      vara: data.vara ?? null,
      tribunalAlias: cnj?.alias ?? null,
      assignees: {
        deleteMany: {},
        create: assigneeIds.map((userId) => ({ userId })),
      },
      parties: {
        deleteMany: {},
        create: parties.map((p, idx) => ({ pole: p.pole, name: p.name, document: p.document, sortOrder: idx })),
      },
      // Se o CNJ mudou (ou ganhou alias), reagendamos a sync imediata.
      ...(aliasChanged ? { nextDatajudSyncAt: null, lastDatajudError: null } : {}),
    },
  });
  if (cnj && (numberChanged || aliasChanged)) fireAndForgetDatajudSync(id);
  revalidatePath(REVALIDATE_LIST);
  revalidatePath(`${REVALIDATE_LIST}/${id}`);
}

export async function deleteProcess(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Processo inválido");

  const existing = await prisma.process.findUnique({ where: { id } });
  if (!existing) return;

  await requireMgr(existing.companyId);
  await prisma.process.delete({ where: { id } });
  revalidatePath(REVALIDATE_LIST);
}

/* ── ProcessStep CRUD ── */

export async function createProcessStep(formData: FormData) {
  const processId = String(formData.get("processId") ?? "");
  if (!processId) throw new Error("Processo inválido");

  const process = await prisma.process.findUnique({ where: { id: processId } });
  if (!process) throw new Error("Processo não encontrado");

  await requireMgr(process.companyId);

  const parsed = stepSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    occurredAt: formData.get("occurredAt"),
    visibleToClient: formData.get("visibleToClient") === "on",
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  const agg = await prisma.processStep.aggregate({
    where: { processId },
    _max: { sortOrder: true },
  });
  const sortOrder = (agg._max.sortOrder ?? 0) + 1;

  await prisma.processStep.create({
    data: {
      processId,
      title: data.title,
      description: data.description ?? null,
      occurredAt: new Date(data.occurredAt),
      visibleToClient: data.visibleToClient,
      sortOrder,
    },
  });
  revalidatePath(`${REVALIDATE_LIST}/${processId}`);
}

export async function updateProcessStep(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Movimentação inválida");

  const step = await prisma.processStep.findUnique({
    where: { id },
    include: { process: { select: { companyId: true } } },
  });
  if (!step) throw new Error("Movimentação não encontrada");

  await requireMgr(step.process.companyId);

  // Movimentações DATAJUD são read-only: o conteúdo vem da API CNJ e
  // seria sobrescrito na próxima sincronização. Apenas a visibilidade
  // ao cliente pode ser alternada (server action `toggleStepVisibility`).
  if (step.source === "DATAJUD") {
    throw new Error(
      "Movimentações importadas do DataJud não podem ser editadas — apenas o toggle de visibilidade é permitido."
    );
  }

  const parsed = stepSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    occurredAt: formData.get("occurredAt"),
    visibleToClient: formData.get("visibleToClient") === "on",
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  await prisma.processStep.update({
    where: { id },
    data: {
      title: data.title,
      description: data.description ?? null,
      occurredAt: new Date(data.occurredAt),
      visibleToClient: data.visibleToClient,
    },
  });
  revalidatePath(`${REVALIDATE_LIST}/${step.processId}`);
}

export async function toggleStepVisibility(stepId: string, visibleToClient: boolean) {
  const step = await prisma.processStep.findUnique({
    where: { id: stepId },
    include: { process: { select: { companyId: true, id: true } } },
  });
  if (!step) throw new Error("Movimentação não encontrada");

  await requireMgr(step.process.companyId);

  await prisma.processStep.update({
    where: { id: stepId },
    data: { visibleToClient },
  });
  revalidatePath(`${REVALIDATE_LIST}/${step.process.id}`);
}

export async function deleteProcessStep(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Movimentação inválida");

  const step = await prisma.processStep.findUnique({
    where: { id },
    include: { process: { select: { companyId: true } } },
  });
  if (!step) return;

  await requireMgr(step.process.companyId);

  // Movimentações DATAJUD são re-sincronizadas a cada 2h — uma exclusão
  // manual seria recriada na próxima passada do cron. Bloqueamos no
  // servidor para refletir o que a UI já não permite.
  if (step.source === "DATAJUD") {
    throw new Error(
      "Movimentações importadas do DataJud não podem ser excluídas — desmarque a visibilidade ao cliente se desejar ocultá-la."
    );
  }

  await prisma.processStep.delete({ where: { id } });
  revalidatePath(`${REVALIDATE_LIST}/${step.processId}`);
}

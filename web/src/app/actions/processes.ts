"use server";

import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const REVALIDATE_LIST = "/dashboard/processos";

/* ── Permission helpers ── */

async function requireMgr(companyId: string) {
  const session = await requireSession();
  const { role, companyId: userCompanyId } = session.user;
  if (role !== ROLES.ADMIN && role !== ROLES.MANAGER) {
    throw new Error("Sem permissão: operação restrita a Admin e Gestor");
  }
  if (role === ROLES.MANAGER && userCompanyId !== companyId) {
    throw new Error("Sem permissão para este escritório");
  }
  return session;
}

/**
 * Validates that `clientId`, if provided, is a CLIENT-role user inside `companyId`.
 * Validates that `assignedToId`, if provided, is a non-CLIENT user inside `companyId`.
 */
async function validateProcessFKs(
  companyId: string,
  clientId?: string,
  assignedToId?: string,
) {
  if (clientId) {
    const client = await prisma.user.findFirst({
      where: { id: clientId, companyId, role: ROLES.CLIENT },
      select: { id: true },
    });
    if (!client) throw new Error("Cliente inválido ou não pertence a este escritório");
  }
  if (assignedToId) {
    const lawyer = await prisma.user.findFirst({
      where: { id: assignedToId, companyId, role: { not: ROLES.CLIENT } },
      select: { id: true },
    });
    if (!lawyer) throw new Error("Responsável inválido ou não pertence a este escritório");
  }
}

/* ── Zod schemas ── */

const processSchema = z.object({
  title: z.string().min(2, "Título deve ter ao menos 2 caracteres"),
  number: z.string().optional(),
  description: z.string().optional(),
  status: z.enum(["ACTIVE", "CLOSED", "ARCHIVED"]).default("ACTIVE"),
  clientId: z.string().cuid().optional().or(z.literal("").transform(() => undefined)),
  assignedToId: z.string().cuid().optional().or(z.literal("").transform(() => undefined)),
});

const stepSchema = z.object({
  title: z.string().min(2, "Título deve ter ao menos 2 caracteres"),
  description: z.string().optional(),
  occurredAt: z.string().refine((v) => !isNaN(new Date(v).getTime()), "Data inválida"),
  visibleToClient: z.boolean().default(true),
});

/* ── Process CRUD ── */

export async function createProcess(formData: FormData) {
  const companyId = String(formData.get("companyId") ?? "");
  if (!companyId) throw new Error("Escritório inválido");

  await requireMgr(companyId);

  // Verify company exists
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } });
  if (!company) throw new Error("Escritório não encontrado");

  const parsed = processSchema.safeParse({
    title: formData.get("title"),
    number: formData.get("number") || undefined,
    description: formData.get("description") || undefined,
    status: formData.get("status") || "ACTIVE",
    clientId: formData.get("clientId") || "",
    assignedToId: formData.get("assignedToId") || "",
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  await validateProcessFKs(companyId, data.clientId, data.assignedToId);

  await prisma.process.create({
    data: {
      title: data.title,
      number: data.number ?? null,
      description: data.description ?? null,
      status: data.status,
      companyId,
      clientId: data.clientId ?? null,
      assignedToId: data.assignedToId ?? null,
    },
  });
  revalidatePath(REVALIDATE_LIST);
}

export async function updateProcess(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Processo inválido");

  const existing = await prisma.process.findUnique({ where: { id } });
  if (!existing) throw new Error("Processo não encontrado");

  const session = await requireMgr(existing.companyId);

  // Determine effective companyId: ADMIN may reassign to another company; MANAGER cannot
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
    clientId: formData.get("clientId") || "",
    assignedToId: formData.get("assignedToId") || "",
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  await validateProcessFKs(targetCompanyId, data.clientId, data.assignedToId);

  await prisma.process.update({
    where: { id },
    data: {
      title: data.title,
      number: data.number ?? null,
      description: data.description ?? null,
      status: data.status,
      companyId: targetCompanyId,
      clientId: data.clientId ?? null,
      assignedToId: data.assignedToId ?? null,
    },
  });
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
  if (!id) throw new Error("Etapa inválida");

  const step = await prisma.processStep.findUnique({
    where: { id },
    include: { process: { select: { companyId: true } } },
  });
  if (!step) throw new Error("Etapa não encontrada");

  await requireMgr(step.process.companyId);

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
  if (!step) throw new Error("Etapa não encontrada");

  await requireMgr(step.process.companyId);

  await prisma.processStep.update({
    where: { id: stepId },
    data: { visibleToClient },
  });
  revalidatePath(`${REVALIDATE_LIST}/${step.process.id}`);
}

export async function deleteProcessStep(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Etapa inválida");

  const step = await prisma.processStep.findUnique({
    where: { id },
    include: { process: { select: { companyId: true } } },
  });
  if (!step) return;

  await requireMgr(step.process.companyId);

  await prisma.processStep.delete({ where: { id } });
  revalidatePath(`${REVALIDATE_LIST}/${step.processId}`);
}

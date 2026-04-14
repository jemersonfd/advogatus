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

  await requireMgr(existing.companyId);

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

  await prisma.process.update({
    where: { id },
    data: {
      title: data.title,
      number: data.number ?? null,
      description: data.description ?? null,
      status: data.status,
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
  const sortOrder = (agg._max.sortOrder ?? 0) + 10;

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

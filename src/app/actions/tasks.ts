"use server";

import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { createNotificationsForUsers } from "@/lib/notifications";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const REVALIDATE = "/dashboard/tarefas";

const taskPayloadSchema = z.object({
  title: z.string().min(2, "Título deve ter ao menos 2 caracteres"),
  description: z.string().optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]),
  dueDate: z
    .string()
    .optional()
    .refine(
      (v) => !v || !isNaN(new Date(v).getTime()),
      "Data-limite inválida"
    ),
  assigneeIds: z.array(z.string().cuid("ID de responsável inválido")).min(1, "Selecione ao menos um responsável"),
  status: z.enum(["PLANNED", "READY", "IN_PROGRESS", "IN_REVIEW", "DONE"]).optional().default("PLANNED"),
});

const statusSchema = z.enum(["PLANNED", "READY", "IN_PROGRESS", "IN_REVIEW", "DONE"]);

/**
 * Returns session and validates the caller is ADMIN, MANAGER, or USER.
 * For MANAGER and USER, also checks the given companyId matches their own.
 */
async function requireManagerOrAdmin(companyId: string) {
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

/**
 * Validates all assigneeIds are non-CLIENT users belonging to the given company.
 */
async function validateAssignees(assigneeIds: string[], companyId: string) {
  const valid = await prisma.user.findMany({
    where: {
      id: { in: assigneeIds },
      companyId,
      role: { not: ROLES.CLIENT },
    },
    select: { id: true },
  });
  if (valid.length !== assigneeIds.length) {
    throw new Error("Um ou mais responsáveis são inválidos para este escritório");
  }
}

export async function createTask(formData: FormData) {
  const companyId = String(formData.get("companyId") ?? "");
  if (!companyId) throw new Error("Escritório inválido");

  const session = await requireManagerOrAdmin(companyId);

  // USER (Advogado) é sempre responsável, mas pode adicionar outros
  let assigneeIds = formData.getAll("assigneeIds").map(String);
  if (session.user.role === ROLES.USER && !assigneeIds.includes(session.user.id)) {
    assigneeIds = [session.user.id, ...assigneeIds];
  }
  const parsed = taskPayloadSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    priority: formData.get("priority"),
    dueDate: formData.get("dueDate") || undefined,
    assigneeIds,
    status: formData.get("status") || undefined,
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  await validateAssignees(data.assigneeIds, companyId);

  // Place new task at the end of its column
  const agg = await prisma.task.aggregate({
    where: { companyId, status: data.status },
    _max: { sortOrder: true },
  });
  const sortOrder = (agg._max.sortOrder ?? 0) + 1000;

  await prisma.task.create({
    data: {
      title: data.title,
      description: data.description ?? null,
      priority: data.priority,
      status: data.status,
      sortOrder,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      companyId,
      createdById: session.user.id,
      assignees: {
        create: data.assigneeIds.map((uid) => ({ userId: uid })),
      },
    },
  });

  await createNotificationsForUsers({
    userIds: data.assigneeIds,
    excludeUserId: session.user.id,
    type: "TASK",
    title: "Nova tarefa atribuída a você",
    message: data.title,
    link: "/dashboard/tarefas",
  });

  revalidatePath(REVALIDATE);
}

export async function updateTask(formData: FormData) {
  const taskId = String(formData.get("id") ?? "");
  if (!taskId) throw new Error("Tarefa inválida");

  // Fetch persisted task first — never trust form companyId for auth
  const existing = await prisma.task.findUnique({ where: { id: taskId } });
  if (!existing) throw new Error("Tarefa não encontrada");

  const session = await requireManagerOrAdmin(existing.companyId);

  // USER (Advogado) pode editar apenas suas próprias tarefas
  if (session.user.role === ROLES.USER) {
    const isAssignee = await prisma.taskAssignee.findFirst({
      where: { taskId, userId: session.user.id },
      select: { taskId: true },
    });
    if (!isAssignee) throw new Error("Sem permissão para editar esta tarefa");
  }

  // USER é sempre responsável — garante que o próprio ID está na lista
  let assigneeIds = formData.getAll("assigneeIds").map(String);
  if (session.user.role === ROLES.USER && !assigneeIds.includes(session.user.id)) {
    assigneeIds = [session.user.id, ...assigneeIds];
  }
  const parsed = taskPayloadSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    priority: formData.get("priority"),
    dueDate: formData.get("dueDate") || undefined,
    assigneeIds,
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  await validateAssignees(data.assigneeIds, existing.companyId);

  await prisma.$transaction([
    prisma.taskAssignee.deleteMany({ where: { taskId } }),
    prisma.task.update({
      where: { id: taskId },
      data: {
        title: data.title,
        description: data.description ?? null,
        priority: data.priority,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        assignees: {
          create: data.assigneeIds.map((uid) => ({ userId: uid })),
        },
      },
    }),
  ]);

  // Notifica todos os responsáveis (exceto quem está editando)
  await createNotificationsForUsers({
    userIds: data.assigneeIds,
    excludeUserId: session.user.id,
    type: "TASK",
    title: "Tarefa atualizada",
    message: data.title,
    link: "/dashboard/tarefas",
  });

  revalidatePath(REVALIDATE);
}

/**
 * Moves a task to a new status and/or position within a column.
 * afterTaskId: place task after this card (null = place at top of column).
 * Permission model: same as updateTaskStatus (CLIENT blocked; USER must be assigned).
 */
export async function reorderTask(formData: FormData) {
  const taskId = String(formData.get("taskId") ?? "");
  const newStatusRaw = String(formData.get("newStatus") ?? "");
  const afterTaskId = (formData.get("afterTaskId") as string | null) || null;

  if (!taskId) throw new Error("Tarefa inválida");

  const parsedStatus = statusSchema.safeParse(newStatusRaw);
  if (!parsedStatus.success) throw new Error("Status inválido");

  const session = await requireSession();
  const { role, id: userId, companyId: userCompanyId } = session.user;

  if (role === ROLES.CLIENT) throw new Error("Sem permissão");

  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { assignees: true },
  });
  if (!task) throw new Error("Tarefa não encontrada");

  if (role === ROLES.MANAGER || role === ROLES.USER) {
    if (userCompanyId !== task.companyId) throw new Error("Sem permissão para este escritório");
  }
  if (role === ROLES.USER) {
    const isAssigned = task.assignees.some((a) => a.userId === userId);
    if (!isAssigned) throw new Error("Você não é responsável por esta tarefa");
  }

  const newStatus = parsedStatus.data;

  // Read + compute + write inside a single interactive transaction to prevent race conditions
  await prisma.$transaction(async (tx) => {
    // All tasks in the target column, excluding the dragged task, ordered by current sortOrder
    const colTasks = await tx.task.findMany({
      where: { companyId: task.companyId, status: newStatus, id: { not: taskId } },
      orderBy: { sortOrder: "asc" },
      select: { id: true },
    });

    // Build the ordered list: insert task after afterTaskId (or at top if null)
    let insertIndex: number;
    if (afterTaskId) {
      const idx = colTasks.findIndex((t) => t.id === afterTaskId);
      insertIndex = idx >= 0 ? idx + 1 : colTasks.length;
    } else {
      insertIndex = 0;
    }

    const ordered = [...colTasks];
    ordered.splice(insertIndex, 0, { id: taskId });

    // Update status and reassign sortOrder for entire target column
    await tx.task.update({ where: { id: taskId }, data: { status: newStatus } });
    for (const [i, t] of ordered.entries()) {
      await tx.task.update({ where: { id: t.id }, data: { sortOrder: (i + 1) * 1000 } });
    }
  });

  revalidatePath(REVALIDATE);
}

export async function deleteTask(formData: FormData) {
  const taskId = String(formData.get("id") ?? "");
  if (!taskId) throw new Error("Tarefa inválida");

  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: { assignees: { select: { userId: true } } },
  });
  if (!task) return;

  const session = await requireManagerOrAdmin(task.companyId);

  const isAdmin = session.user.role === ROLES.ADMIN;
  const isAssignee = task.assignees.some((a) => a.userId === session.user.id);

  if (!isAdmin && !isAssignee) {
    throw new Error("Sem permissão: você só pode excluir tarefas às quais está vinculado");
  }

  await prisma.task.delete({ where: { id: taskId } });
  revalidatePath(REVALIDATE);
}

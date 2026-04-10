"use server";

import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const REVALIDATE = "/dashboard/tarefas";

const taskSchema = z.object({
  title: z.string().min(2, "Título deve ter ao menos 2 caracteres"),
  description: z.string().optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]),
  dueDate: z.string().optional(),
  companyId: z.string().min(1),
  assigneeIds: z.array(z.string()).min(1, "Selecione ao menos um responsável"),
});

const statusSchema = z.enum(["PLANNED", "READY", "IN_PROGRESS", "IN_REVIEW", "DONE"]);

async function ensureTaskPermission(companyId: string) {
  const session = await requireSession();
  const { role, companyId: userCompanyId } = session.user;
  if (role === ROLES.CLIENT) throw new Error("Sem permissão");
  if (
    (role === ROLES.MANAGER || role === ROLES.USER) &&
    userCompanyId !== companyId
  ) {
    throw new Error("Sem permissão para este escritório");
  }
  return session;
}

async function ensureEditPermission(taskId: string) {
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
  return { task, session };
}

export async function createTask(formData: FormData) {
  const assigneeIds = formData.getAll("assigneeIds").map(String);
  const parsed = taskSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    priority: formData.get("priority"),
    dueDate: formData.get("dueDate") || undefined,
    companyId: formData.get("companyId"),
    assigneeIds,
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  await ensureTaskPermission(data.companyId);

  await prisma.task.create({
    data: {
      title: data.title,
      description: data.description ?? null,
      priority: data.priority,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      companyId: data.companyId,
      assignees: {
        create: data.assigneeIds.map((uid) => ({ userId: uid })),
      },
    },
  });
  revalidatePath(REVALIDATE);
}

export async function updateTask(formData: FormData) {
  const taskId = String(formData.get("id") ?? "");
  if (!taskId) throw new Error("Tarefa inválida");

  const assigneeIds = formData.getAll("assigneeIds").map(String);
  const parsed = taskSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    priority: formData.get("priority"),
    dueDate: formData.get("dueDate") || undefined,
    companyId: formData.get("companyId"),
    assigneeIds,
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  const session = await requireSession();
  const { role, companyId: userCompanyId } = session.user;
  if (role === ROLES.CLIENT) throw new Error("Sem permissão");
  if (
    (role === ROLES.MANAGER || role === ROLES.USER) &&
    userCompanyId !== data.companyId
  ) {
    throw new Error("Sem permissão para este escritório");
  }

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
  revalidatePath(REVALIDATE);
}

export async function updateTaskStatus(formData: FormData) {
  const taskId = String(formData.get("id") ?? "");
  const statusRaw = String(formData.get("status") ?? "");
  if (!taskId) throw new Error("Tarefa inválida");

  const parsed = statusSchema.safeParse(statusRaw);
  if (!parsed.success) throw new Error("Status inválido");

  await ensureEditPermission(taskId);

  await prisma.task.update({
    where: { id: taskId },
    data: { status: parsed.data },
  });
  revalidatePath(REVALIDATE);
}

export async function deleteTask(formData: FormData) {
  const taskId = String(formData.get("id") ?? "");
  if (!taskId) throw new Error("Tarefa inválida");

  const session = await requireSession();
  const { role, companyId: userCompanyId } = session.user;
  if (role === ROLES.CLIENT || role === ROLES.USER) throw new Error("Sem permissão");

  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) return;
  if (role === ROLES.MANAGER && userCompanyId !== task.companyId) {
    throw new Error("Sem permissão para este escritório");
  }

  await prisma.task.delete({ where: { id: taskId } });
  revalidatePath(REVALIDATE);
}

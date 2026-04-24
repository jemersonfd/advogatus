"use server";

import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { createNotification } from "@/lib/notifications";
import { revalidatePath } from "next/cache";
import { z } from "zod";

function formatEventWhen(date: Date): string {
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const eventSchema = z
  .object({
    title: z.string().min(2),
    description: z.string().optional(),
    startAt: z.string().min(1),
    endAt: z.string().min(1),
    userId: z.string().min(1),
    companyId: z.string().min(1),
  })
  .refine((d) => new Date(d.endAt) > new Date(d.startAt), {
    message: "Horário final deve ser maior que o inicial",
    path: ["endAt"],
  });

async function ensureAgendaPermission(companyId: string) {
  const session = await requireSession();
  const isManager = session.user.role === ROLES.MANAGER;
  const isUser = session.user.role === ROLES.USER;

  if (isUser && session.user.companyId !== companyId) {
    throw new Error("Sem permissão para este escritório");
  }
  if (isManager && session.user.companyId !== companyId) {
    throw new Error("Sem permissão para este escritório");
  }
  return session;
}

export async function createAgendaEvent(formData: FormData) {
  const parsed = eventSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    startAt: formData.get("startAt"),
    endAt: formData.get("endAt"),
    userId: formData.get("userId"),
    companyId: formData.get("companyId"),
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  const session = await ensureAgendaPermission(data.companyId);

  const member = await prisma.user.findFirst({
    where: { id: data.userId, companyId: data.companyId },
  });
  if (!member) throw new Error("Colaborador inválido para este escritório");

  await prisma.calendarEvent.create({
    data: {
      title: data.title,
      description: data.description ?? null,
      startAt: new Date(data.startAt),
      endAt: new Date(data.endAt),
      companyId: data.companyId,
      userId: data.userId,
    },
  });

  if (data.userId !== session.user.id) {
    await createNotification({
      userId: data.userId,
      type: "AGENDA",
      title: "Novo compromisso na sua agenda",
      message: `${data.title} — ${formatEventWhen(new Date(data.startAt))}`,
      link: "/dashboard/agenda",
    });
  }

  revalidatePath("/dashboard/agenda");
}

export async function updateAgendaEvent(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Evento inválido");
  const parsed = eventSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    startAt: formData.get("startAt"),
    endAt: formData.get("endAt"),
    userId: formData.get("userId"),
    companyId: formData.get("companyId"),
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  // Deriva companyId do evento existente — não confia no input do formulário
  const existing = await prisma.calendarEvent.findUnique({
    where: { id },
    select: { companyId: true },
  });
  if (!existing) throw new Error("Evento não encontrado");

  const session = await ensureAgendaPermission(existing.companyId);

  // Valida que o responsável pertence ao mesmo escritório do evento
  const member = await prisma.user.findFirst({
    where: { id: data.userId, companyId: existing.companyId },
    select: { id: true },
  });
  if (!member) throw new Error("Colaborador inválido para este escritório");

  await prisma.calendarEvent.update({
    where: { id },
    data: {
      title: data.title,
      description: data.description ?? null,
      startAt: new Date(data.startAt),
      endAt: new Date(data.endAt),
      companyId: existing.companyId,
      userId: data.userId,
    },
  });

  // Notifica o responsável quando ele não é a mesma pessoa que está editando
  if (data.userId !== session.user.id) {
    await createNotification({
      userId: data.userId,
      type: "AGENDA",
      title: "Compromisso atualizado",
      message: `${data.title} — ${formatEventWhen(new Date(data.startAt))}`,
      link: "/dashboard/agenda",
    });
  }

  revalidatePath("/dashboard/agenda");
}

export async function moveAgendaEvent(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const startAt = String(formData.get("startAt") ?? "");
  const endAt = String(formData.get("endAt") ?? "");
  if (!id || !startAt || !endAt) throw new Error("Dados inválidos");
  if (new Date(endAt) <= new Date(startAt)) {
    throw new Error("Horário final deve ser maior que o inicial");
  }

  const existing = await prisma.calendarEvent.findUnique({ where: { id } });
  if (!existing) throw new Error("Compromisso não encontrado");
  await ensureAgendaPermission(existing.companyId);

  await prisma.calendarEvent.update({
    where: { id },
    data: {
      startAt: new Date(startAt),
      endAt: new Date(endAt),
    },
  });
  revalidatePath("/dashboard/agenda");
}

export async function deleteAgendaEvent(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Evento inválido");
  const event = await prisma.calendarEvent.findUnique({ where: { id } });
  if (!event) return;
  await ensureAgendaPermission(event.companyId);
  await prisma.calendarEvent.delete({ where: { id } });
  revalidatePath("/dashboard/agenda");
}

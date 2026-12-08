"use server";

import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { createNotification } from "@/lib/notifications";
import { sendCompanyEmail } from "@/lib/email";
import { revalidatePath } from "next/cache";
import { z } from "zod";

function formatEventWhen(date: Date): string {
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

/**
 * Escapa caracteres com significado em HTML para evitar injeção quando
 * variáveis fornecidas pelo usuário (título do evento, nome do organizador,
 * nome do convidado, etc.) são interpoladas no template do e-mail.
 */
function escapeHtml(value: string | null | undefined): string {
  if (value == null) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function siteBaseUrl(): string {
  if (process.env.NEXTAUTH_URL) return process.env.NEXTAUTH_URL.replace(/\/$/, "");
  if (process.env.REPLIT_DEV_DOMAIN) return `https://${process.env.REPLIT_DEV_DOMAIN}`;
  return "http://localhost:5000";
}

const MAX_REMINDER_MINUTES = 7 * 24 * 60; // 7 dias

const eventSchema = z
  .object({
    title: z.string().min(2),
    description: z.string().optional(),
    startAt: z.string().min(1),
    endAt: z.string().min(1),
    companyId: z.string().min(1),
    meetingLink: z.string().url("Link inválido").optional().or(z.literal("")),
    roomId: z.string().optional(),
    reminderMinutes: z
      .string()
      .optional()
      .transform((v) => {
        if (!v || v === "") return null;
        const n = parseInt(v, 10);
        if (!Number.isFinite(n) || n < 1 || n > MAX_REMINDER_MINUTES) return null;
        return n;
      }),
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

function parseGuests(formData: FormData) {
  const userIds = [...new Set(formData.getAll("guestUserIds").map(String).filter(Boolean))];
  const emails = [
    ...new Set(
      formData
        .getAll("guestEmails")
        .map(String)
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
    ),
  ];
  return { guestUserIds: userIds, guestEmails: emails };
}

async function validateGuestUsers(userIds: string[], companyId: string) {
  if (userIds.length === 0) return;
  const valid = await prisma.user.findMany({
    where: { id: { in: userIds }, companyId },
    select: { id: true },
  });
  if (valid.length !== userIds.length) {
    throw new Error("Um ou mais convidados são inválidos para este escritório");
  }
}

async function sendInviteEmail(opts: {
  companyId: string;
  toEmail: string;
  toName: string | null;
  organizerName: string;
  eventTitle: string;
  startAt: Date;
  endAt: Date;
  token: string;
}) {
  const base = siteBaseUrl();
  const acceptUrl = `${base}/convite/${opts.token}?action=accept`;
  const rejectUrl = `${base}/convite/${opts.token}?action=reject`;
  const when = formatEventWhen(opts.startAt);
  const whenEnd = opts.endAt.toLocaleString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  // Variáveis controladas pelo usuário (nome, título do evento, nome do
  // convidado) são escapadas antes de entrar no template HTML para evitar
  // injeção. URLs e datas formatadas são geradas pelo servidor a partir de
  // valores confiáveis (token assinado, env vars), então não precisam de
  // escape — mas mantemos `escapeHtml` no token por defesa em profundidade.
  const safeOrganizer = escapeHtml(opts.organizerName);
  const safeTitle = escapeHtml(opts.eventTitle);
  const safeName = escapeHtml(opts.toName);
  const safeGreeting = safeName ? `Olá, ${safeName}!` : "Olá!";
  const safeToken = encodeURIComponent(opts.token);

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="font-family:Arial,sans-serif;background:#f8fafc;margin:0;padding:24px">
<div style="max-width:540px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.08)">
  <div style="background:#1a4f7e;padding:24px 28px">
    <h1 style="color:#fff;margin:0;font-size:20px">📅 Convite para compromisso</h1>
  </div>
  <div style="padding:28px">
    <p style="margin-top:0;color:#334155">${safeGreeting}</p>
    <p style="color:#334155"><strong>${safeOrganizer}</strong> convidou você para o seguinte compromisso:</p>
    <div style="background:#f1f5f9;border-radius:8px;padding:16px;margin:20px 0">
      <p style="margin:0;font-size:18px;font-weight:700;color:#0f172a">${safeTitle}</p>
      <p style="margin:8px 0 0;color:#475569;font-size:14px">📆 ${when} – ${whenEnd}</p>
    </div>
    <p style="color:#334155;margin-bottom:24px">Confirme sua presença clicando em um dos botões abaixo:</p>
    <div style="display:flex;gap:12px;flex-wrap:wrap">
      <a href="${acceptUrl}" style="display:inline-block;background:#16a34a;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px">✅ Confirmar presença</a>
      <a href="${rejectUrl}" style="display:inline-block;background:#dc2626;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px">❌ Não vou poder ir</a>
    </div>
    <p style="color:#94a3b8;font-size:12px;margin-top:32px">Ou acesse o link: ${base}/convite/${safeToken}</p>
  </div>
</div>
</body>
</html>`;

  const greeting = opts.toName ? `Olá, ${opts.toName}!` : "Olá!";
  const text = `${greeting}\n\n${opts.organizerName} convidou você para:\n\n${opts.eventTitle}\n${when} – ${whenEnd}\n\nConfirmar presença: ${acceptUrl}\nNão vou poder ir: ${rejectUrl}`;

  try {
    await sendCompanyEmail({
      companyId: opts.companyId,
      to: opts.toEmail,
      subject: `Convite: ${opts.eventTitle}`,
      html,
      text,
    });
  } catch (err) {
    // Não logar `err` cru: pode conter o endereço do destinatário ou outros
    // dados pessoais. Logamos só a classe/mensagem do erro.
    const reason = err instanceof Error ? err.message : "erro desconhecido";
    console.error(`[agenda] failed to send invite email: ${reason}`);
  }
}

export async function createAgendaEvent(formData: FormData) {
  const meetingLinkRaw = String(formData.get("meetingLink") ?? "").trim() || undefined;
  const parsed = eventSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    startAt: formData.get("startAt"),
    endAt: formData.get("endAt"),
    companyId: formData.get("companyId"),
    meetingLink: meetingLinkRaw,
    roomId: formData.get("roomId") || undefined,
    reminderMinutes: formData.get("reminderMinutes") ?? "",
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  const session = await ensureAgendaPermission(data.companyId);
  const { guestUserIds, guestEmails } = parseGuests(formData);

  await validateGuestUsers(guestUserIds, data.companyId);

  const event = await prisma.calendarEvent.create({
    data: {
      title: data.title,
      description: data.description ?? null,
      startAt: new Date(data.startAt),
      endAt: new Date(data.endAt),
      companyId: data.companyId,
      createdById: session.user.id,
      meetingLink: data.meetingLink || null,
      roomId: data.roomId || null,
      reminderMinutes: data.reminderMinutes ?? null,
      invites: {
        create: [
          ...guestUserIds.map((uid) => ({
            userId: uid,
            status: "PENDING" as const,
          })),
          ...guestEmails.map((email) => ({
            email,
            status: "PENDING" as const,
          })),
        ],
      },
    },
    include: {
      invites: { select: { id: true, userId: true, email: true, name: true, token: true } },
    },
  });

  await Promise.all([
    // In-app notifications for internal guests
    ...event.invites
      .filter((inv) => inv.userId && inv.userId !== session.user.id)
      .map((inv) =>
        createNotification({
          userId: inv.userId!,
          type: "EVENT_INVITE",
          title: "Você foi convidado para um compromisso",
          message: `${data.title} — ${formatEventWhen(new Date(data.startAt))}`,
          link: "/dashboard/agenda",
          inviteId: inv.id,
        })
      ),
    // Email invites for external guests
    ...event.invites
      .filter((inv) => inv.email)
      .map((inv) =>
        sendInviteEmail({
          companyId: data.companyId,
          toEmail: inv.email!,
          toName: inv.name,
          organizerName: session.user.name ?? "Organizador",
          eventTitle: data.title,
          startAt: new Date(data.startAt),
          endAt: new Date(data.endAt),
          token: inv.token,
        })
      ),
  ]);

  revalidatePath("/dashboard/agenda");
}

export async function updateAgendaEvent(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Evento inválido");
  const meetingLinkRaw = String(formData.get("meetingLink") ?? "").trim() || undefined;
  const parsed = eventSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    startAt: formData.get("startAt"),
    endAt: formData.get("endAt"),
    companyId: formData.get("companyId"),
    meetingLink: meetingLinkRaw,
    roomId: formData.get("roomId") || undefined,
    reminderMinutes: formData.get("reminderMinutes") ?? "",
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  const data = parsed.data;

  const existing = await prisma.calendarEvent.findUnique({
    where: { id },
    select: {
      companyId: true,
      startAt: true,
      reminderMinutes: true,
      invites: { select: { id: true, userId: true, email: true, name: true, token: true, status: true } },
    },
  });
  if (!existing) throw new Error("Evento não encontrado");

  const session = await ensureAgendaPermission(existing.companyId);
  const { guestUserIds, guestEmails } = parseGuests(formData);

  await validateGuestUsers(guestUserIds, existing.companyId);

  const prevUserIds = new Set(existing.invites.filter((i) => i.userId).map((i) => i.userId!));
  const prevEmails = new Set(existing.invites.filter((i) => i.email).map((i) => i.email!));

  const newUserIds = guestUserIds.filter((uid) => !prevUserIds.has(uid));
  const newEmails = guestEmails.filter((em) => !prevEmails.has(em));
  const removedInviteIds = existing.invites
    .filter(
      (inv) =>
        (inv.userId && !guestUserIds.includes(inv.userId)) ||
        (inv.email && !guestEmails.includes(inv.email))
    )
    .map((inv) => inv.id);

  // Se startAt ou reminderMinutes mudou, limpa notificações de lembrete antigas
  // para que o send-reminders crie novas com o horário/antecedência corretos.
  const oldStartAt = existing.startAt ?? null;
  const newStartAt = new Date(data.startAt);
  const startAtChanged =
    !oldStartAt || oldStartAt.getTime() !== newStartAt.getTime();
  const reminderChanged = (existing.reminderMinutes ?? null) !== (data.reminderMinutes ?? null);

  if (startAtChanged || reminderChanged) {
    await prisma.notification.deleteMany({
      where: {
        type: "AGENDA_REMINDER",
        link: `/dashboard/agenda?event=${id}`,
      },
    });
  }

  await prisma.calendarEvent.update({
    where: { id },
    data: {
      title: data.title,
      description: data.description ?? null,
      startAt: newStartAt,
      endAt: new Date(data.endAt),
      companyId: existing.companyId,
      meetingLink: data.meetingLink || null,
      roomId: data.roomId || null,
      reminderMinutes: data.reminderMinutes ?? null,
      invites: {
        deleteMany: removedInviteIds.length > 0 ? { id: { in: removedInviteIds } } : undefined,
        create: [
          ...newUserIds.map((uid) => ({ userId: uid, status: "PENDING" as const })),
          ...newEmails.map((email) => ({ email, status: "PENDING" as const })),
        ],
      },
    },
    include: {
      invites: {
        where: { id: { notIn: removedInviteIds } },
        select: { id: true, userId: true, email: true, name: true, token: true },
      },
    },
  });

  const createdInvites = await prisma.eventInvite.findMany({
    where: {
      eventId: id,
      OR: [
        { userId: { in: newUserIds } },
        { email: { in: newEmails } },
      ],
    },
    select: { id: true, userId: true, email: true, name: true, token: true },
  });

  await Promise.all([
    ...createdInvites
      .filter((inv) => inv.userId && inv.userId !== session.user.id)
      .map((inv) =>
        createNotification({
          userId: inv.userId!,
          type: "EVENT_INVITE",
          title: "Você foi convidado para um compromisso",
          message: `${data.title} — ${formatEventWhen(new Date(data.startAt))}`,
          link: "/dashboard/agenda",
          inviteId: inv.id,
        })
      ),
    ...createdInvites
      .filter((inv) => inv.email)
      .map((inv) =>
        sendInviteEmail({
          companyId: existing.companyId,
          toEmail: inv.email!,
          toName: inv.name,
          organizerName: session.user.name ?? "Organizador",
          eventTitle: data.title,
          startAt: new Date(data.startAt),
          endAt: new Date(data.endAt),
          token: inv.token,
        })
      ),
  ]);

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

  const existing = await prisma.calendarEvent.findUnique({
    where: { id },
    select: { companyId: true, startAt: true },
  });
  if (!existing) throw new Error("Compromisso não encontrado");
  await ensureAgendaPermission(existing.companyId);

  const newStartAt = new Date(startAt);
  const startAtChanged =
    !existing.startAt || existing.startAt.getTime() !== newStartAt.getTime();

  if (startAtChanged) {
    // Limpa notificações de lembrete antigas para que send-reminders gere novas
    await prisma.notification.deleteMany({
      where: {
        type: "AGENDA_REMINDER",
        link: `/dashboard/agenda?event=${id}`,
      },
    });
  }

  await prisma.calendarEvent.update({
    where: { id },
    data: {
      startAt: newStartAt,
      endAt: new Date(endAt),
    },
  });
  revalidatePath("/dashboard/agenda");
}

export async function createAgendaBlock(formData: FormData): Promise<{ error?: string }> {
  const session = await requireSession();
  if (session.user.role === ROLES.CLIENT) return { error: "Sem permissão" };

  const startDate = String(formData.get("startDate") ?? "");
  const endDate = String(formData.get("endDate") ?? "");
  const label = String(formData.get("label") ?? "").trim() || null;

  if (!startDate || !endDate) return { error: "Datas obrigatórias" };

  const start = new Date(`${startDate}T00:00:00-03:00`);
  const end = new Date(`${endDate}T00:00:00-03:00`);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return { error: "Datas inválidas" };
  if (end < start) return { error: "Data de fim deve ser igual ou posterior à data de início" };

  let companyId = session.user.companyId;
  if (!companyId && session.user.role === ROLES.ADMIN) {
    const first = await prisma.company.findFirst({ orderBy: { createdAt: "asc" } });
    companyId = first?.id ?? null;
  }
  if (!companyId) return { error: "Escritório não encontrado" };

  await prisma.agendaBlock.create({
    data: { companyId, startDate: start, endDate: end, label, createdById: session.user.id },
  });

  revalidatePath("/dashboard/agenda");
  return {};
}

export async function deleteAgendaBlock(formData: FormData): Promise<{ error?: string }> {
  const session = await requireSession();
  if (session.user.role === ROLES.CLIENT) return { error: "Sem permissão" };

  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "ID inválido" };

  const block = await prisma.agendaBlock.findUnique({ where: { id } });
  if (!block) return { error: "Bloqueio não encontrado" };

  const companyId = session.user.companyId;
  if (session.user.role !== ROLES.ADMIN && block.companyId !== companyId) {
    return { error: "Sem permissão" };
  }

  await prisma.agendaBlock.delete({ where: { id } });
  revalidatePath("/dashboard/agenda");
  return {};
}

/** Abre apenas o dia `dayKey` (YYYY-MM-DD) dentro de um bloco.
 * - Dia único: deleta o bloco
 * - Primeiro dia: avança startDate em 1 dia
 * - Último dia: recua endDate em 1 dia
 * - Dia intermediário: divide o bloco em dois (antes e depois do dia)
 */
export async function openAgendaBlockDay(formData: FormData): Promise<{ error?: string }> {
  const session = await requireSession();
  if (session.user.role === ROLES.CLIENT) return { error: "Sem permissão" };

  const id = String(formData.get("id") ?? "");
  const dayKey = String(formData.get("dayKey") ?? "");
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) return { error: "Parâmetros inválidos" };

  const block = await prisma.agendaBlock.findUnique({ where: { id } });
  if (!block) return { error: "Bloqueio não encontrado" };

  const companyId = session.user.companyId;
  if (session.user.role !== ROLES.ADMIN && block.companyId !== companyId) {
    return { error: "Sem permissão" };
  }

  const startKey = block.startDate.toISOString().slice(0, 10);
  const endKey   = block.endDate.toISOString().slice(0, 10);

  /** Meia-noite BRT do dia seguinte a `key`. */
  function nextDayBRT(key: string): Date {
    const ms = new Date(`${key}T00:00:00-03:00`).getTime() + 86_400_000;
    return new Date(ms);
  }
  /** Meia-noite BRT do dia anterior a `key`. */
  function prevDayBRT(key: string): Date {
    const ms = new Date(`${key}T00:00:00-03:00`).getTime() - 86_400_000;
    return new Date(ms);
  }

  if (startKey === endKey) {
    await prisma.agendaBlock.delete({ where: { id } });
  } else if (dayKey === startKey) {
    await prisma.agendaBlock.update({ where: { id }, data: { startDate: nextDayBRT(dayKey) } });
  } else if (dayKey === endKey) {
    await prisma.agendaBlock.update({ where: { id }, data: { endDate: prevDayBRT(dayKey) } });
  } else {
    await prisma.$transaction([
      prisma.agendaBlock.delete({ where: { id } }),
      prisma.agendaBlock.create({
        data: {
          companyId: block.companyId,
          startDate: block.startDate,
          endDate: prevDayBRT(dayKey),
          label: block.label,
          createdById: block.createdById,
        },
      }),
      prisma.agendaBlock.create({
        data: {
          companyId: block.companyId,
          startDate: nextDayBRT(dayKey),
          endDate: block.endDate,
          label: block.label,
          createdById: block.createdById,
        },
      }),
    ]);
  }

  revalidatePath("/dashboard/agenda");
  return {};
}

export async function deleteAgendaEvent(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Evento inválido");
  const event = await prisma.calendarEvent.findUnique({ where: { id } });
  if (!event) return;
  const session = await ensureAgendaPermission(event.companyId);

  const isAdminOrManager =
    session.user.role === ROLES.ADMIN || session.user.role === ROLES.MANAGER;
  if (!isAdminOrManager && event.createdById !== session.user.id) {
    throw new Error("Sem permissão: você só pode excluir seus próprios compromissos");
  }

  await prisma.calendarEvent.delete({ where: { id } });
  revalidatePath("/dashboard/agenda");
}

"use server";

import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/auth-helpers";
import { createNotification } from "@/lib/notifications";
import { revalidatePath } from "next/cache";

export type InviteStatus = "PENDING" | "ACCEPTED" | "REJECTED";

/**
 * Authenticated user responds to their own invite (from bell notification or agenda card).
 */
export async function respondEventInvite(
  inviteId: string,
  status: InviteStatus
): Promise<void> {
  const session = await requireSession();
  if (!inviteId || !["ACCEPTED", "REJECTED"].includes(status)) return;

  const invite = await prisma.eventInvite.findFirst({
    where: { id: inviteId, userId: session.user.id },
    include: {
      event: { select: { id: true, title: true, startAt: true, createdById: true } },
    },
  });
  if (!invite) throw new Error("Convite não encontrado");
  if (invite.status !== "PENDING") return;

  await prisma.eventInvite.update({
    where: { id: inviteId },
    data: { status, respondedAt: new Date() },
  });

  await prisma.notification.updateMany({
    where: { inviteId, userId: session.user.id },
    data: { read: true },
  });

  if (invite.event.createdById !== session.user.id) {
    const when = invite.event.startAt.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    await createNotification({
      userId: invite.event.createdById,
      type: "AGENDA",
      title:
        status === "ACCEPTED"
          ? "Convite aceito"
          : "Convite recusado",
      message: `${session.user.name ?? "Usuário"} ${status === "ACCEPTED" ? "aceitou" : "recusou"} o convite para "${invite.event.title}" — ${when}`,
      link: "/dashboard/agenda",
    });
  }

  revalidatePath("/dashboard/agenda");
}

/**
 * Public (no-auth) response via e-mail token link.
 * Returns event info for the confirmation page or null if token is invalid/already responded.
 */
export async function respondEventInviteByToken(
  token: string,
  status: InviteStatus
): Promise<{ eventTitle: string; startAt: Date; status: InviteStatus } | null> {
  if (!token || !["ACCEPTED", "REJECTED"].includes(status)) return null;

  const invite = await prisma.eventInvite.findUnique({
    where: { token },
    include: {
      event: { select: { id: true, title: true, startAt: true, createdById: true } },
    },
  });
  if (!invite) return null;

  // Idempotent: if already responded, return current state without re-processing
  if (invite.status !== "PENDING") {
    return {
      eventTitle: invite.event.title,
      startAt: invite.event.startAt,
      status: invite.status as InviteStatus,
    };
  }

  await prisma.eventInvite.update({
    where: { token },
    data: { status, respondedAt: new Date() },
  });

  if (invite.event.createdById) {
    const when = invite.event.startAt.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    const displayName = invite.name ?? invite.email ?? "Convidado externo";
    await createNotification({
      userId: invite.event.createdById,
      type: "AGENDA",
      title: status === "ACCEPTED" ? "Convite aceito" : "Convite recusado",
      message: `${displayName} ${status === "ACCEPTED" ? "aceitou" : "recusou"} o convite para "${invite.event.title}" — ${when}`,
      link: "/dashboard/agenda",
    });
  }

  revalidatePath("/dashboard/agenda");
  return {
    eventTitle: invite.event.title,
    startAt: invite.event.startAt,
    status,
  };
}

/**
 * Get a single invite by token (for public page preview).
 */
export async function getEventInviteByToken(token: string): Promise<{
  id: string;
  status: InviteStatus;
  name: string | null;
  email: string | null;
  event: {
    title: string;
    startAt: Date;
    endAt: Date;
    description: string | null;
    organizerName: string | null;
  };
} | null> {
  if (!token) return null;
  const invite = await prisma.eventInvite.findUnique({
    where: { token },
    include: {
      event: {
        select: {
          title: true,
          startAt: true,
          endAt: true,
          description: true,
          createdBy: { select: { name: true } },
        },
      },
    },
  });
  if (!invite) return null;
  return {
    id: invite.id,
    status: invite.status as InviteStatus,
    name: invite.name,
    email: invite.email,
    event: {
      title: invite.event.title,
      startAt: invite.event.startAt,
      endAt: invite.event.endAt,
      description: invite.event.description,
      organizerName: invite.event.createdBy.name,
    },
  };
}

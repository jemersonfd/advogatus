"use server";

import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";

export type NotificationType = "AGENDA" | "AGENDA_REMINDER" | "TASK" | "EVENT_INVITE";

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
  inviteId: string | null;
  read: boolean;
  createdAt: Date;
}

export async function listNotifications(): Promise<NotificationItem[]> {
  const session = await requireSession();
  const rows = await prisma.notification.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return rows.map((r) => ({
    id: r.id,
    type: r.type as NotificationType,
    title: r.title,
    message: r.message,
    link: r.link,
    inviteId: r.inviteId,
    read: r.read,
    createdAt: r.createdAt,
  }));
}

export async function countUnreadNotifications(): Promise<number> {
  const session = await requireSession();
  return prisma.notification.count({
    where: { userId: session.user.id, read: false },
  });
}

export async function markNotificationRead(id: string): Promise<void> {
  if (!id) return;
  const session = await requireSession();
  await prisma.notification.updateMany({
    where: { id, userId: session.user.id },
    data: { read: true },
  });
}

export async function markAllNotificationsRead(): Promise<void> {
  const session = await requireSession();
  await prisma.notification.updateMany({
    where: { userId: session.user.id, read: false },
    data: { read: true },
  });
}

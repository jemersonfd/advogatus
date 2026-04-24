import { prisma } from "@/lib/prisma";

export type NotificationType = "AGENDA" | "TASK" | "EVENT_INVITE";

interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string | null;
  inviteId?: string | null;
}

/**
 * Internal helper used by server actions to deliver an in-app notification
 * to a user. Errors are swallowed so the original action never fails because
 * of a notification side-effect.
 */
export async function createNotification(input: CreateNotificationInput): Promise<void> {
  try {
    await prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        message: input.message,
        link: input.link ?? null,
        inviteId: input.inviteId ?? null,
      },
    });
  } catch (err) {
    console.error("[notifications] failed to create notification", err);
  }
}

/**
 * Same as createNotification but fans out to many recipients in parallel.
 * Recipients equal to `excludeUserId` are skipped (used to avoid notifying
 * the actor of their own action).
 */
export async function createNotificationsForUsers(params: {
  userIds: string[];
  excludeUserId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  link?: string | null;
  inviteId?: string | null;
}): Promise<void> {
  const targets = params.userIds.filter((uid) => uid && uid !== params.excludeUserId);
  if (targets.length === 0) return;
  await Promise.all(
    targets.map((uid) =>
      createNotification({
        userId: uid,
        type: params.type,
        title: params.title,
        message: params.message,
        link: params.link,
        inviteId: params.inviteId,
      })
    )
  );
}

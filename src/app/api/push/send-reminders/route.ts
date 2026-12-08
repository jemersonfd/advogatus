import { type NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { sendPushNotification } from "@/lib/push";

export const dynamic = "force-dynamic";

const STANDARD_LEAD = [15, 30, 45, 60];
const MAX_CUSTOM_LEAD_MIN = 7 * 24 * 60; // 7 dias
// Janela de tolerância (em minutos) para tolerar atraso na execução do job
const TOLERANCE_MIN = 2;

function fmtBR(date: Date) {
  return date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

function formatLeadLabel(minutes: number): string {
  if (minutes >= 1440 && minutes % 1440 === 0) {
    const d = minutes / 1440;
    return d === 1 ? "1 dia" : `${d} dias`;
  }
  if (minutes >= 60 && minutes % 60 === 0) {
    const h = minutes / 60;
    return h === 1 ? "1 hora" : `${h} horas`;
  }
  return `${minutes} minutos`;
}

type RecipientUser = {
  id: string;
  notificationsEnabled: boolean;
  notificationLeadMinutes: number;
  pushSubscriptions: { endpoint: string; p256dh: string; auth: string }[];
  company: { slug: string | null } | null;
};

async function sendForRecipients(
  event: { id: string; title: string; startAt: Date; reminderMinutes: number | null },
  recipients: RecipientUser[],
  leadMin: number,
  counters: { sent: number; skipped: number; failed: number; stale: string[] }
) {
  const seen = new Set<string>();
  const unique = recipients.filter((u) => {
    if (seen.has(u.id)) return false;
    seen.add(u.id);
    return true;
  });

  for (const u of unique) {
    if (!u.notificationsEnabled) {
      counters.skipped++;
      continue;
    }
    const effectiveLeadMin = event.reminderMinutes ?? u.notificationLeadMinutes;
    if (effectiveLeadMin !== leadMin) continue;

    const link = `/dashboard/agenda?event=${event.id}`;
    const startTime = fmtBR(event.startAt);
    const minLabel = formatLeadLabel(leadMin);
    const title = event.title;
    const body = `Começa às ${startTime} — em ${minLabel}`;
    const dedupeKey = `${event.id}:${u.id}:${leadMin}`;

    let notification: { id: string };
    try {
      notification = await prisma.notification.create({
        data: { userId: u.id, type: "AGENDA_REMINDER", title, message: body, link, dedupeKey },
        select: { id: true },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        counters.skipped++;
        continue;
      }
      throw err;
    }

    const companySlug = u.company?.slug;
    const icon = companySlug
      ? `/api/pwa/icon?slug=${encodeURIComponent(companySlug)}&size=192`
      : undefined;

    for (const sub of u.pushSubscriptions) {
      const ok = await sendPushNotification(sub.endpoint, sub.p256dh, sub.auth, {
        id: notification.id,
        title,
        body,
        url: link,
        icon,
      });
      if (ok) counters.sent++;
      else {
        counters.failed++;
        counters.stale.push(sub.endpoint);
      }
    }
  }
}

const eventInclude = {
  createdBy: {
    select: {
      id: true,
      notificationsEnabled: true,
      notificationLeadMinutes: true,
      pushSubscriptions: true,
      company: { select: { slug: true } },
    },
  },
  invites: {
    where: { status: "ACCEPTED", userId: { not: null } },
    include: {
      user: {
        select: {
          id: true,
          notificationsEnabled: true,
          notificationLeadMinutes: true,
          pushSubscriptions: true,
          company: { select: { slug: true } },
        },
      },
    },
  },
} as const;

function buildRecipients(event: {
  createdBy: RecipientUser | null;
  invites: { user: RecipientUser | null }[];
}): RecipientUser[] {
  const list: RecipientUser[] = [];
  if (event.createdBy) list.push(event.createdBy);
  for (const inv of event.invites) {
    if (inv.user) list.push(inv.user);
  }
  return list;
}

export async function GET(req: NextRequest) {
  const session = await auth();
  const internalToken = process.env.INTERNAL_CRON_TOKEN;
  const headerToken = req.headers.get("x-cron-token");
  const authorized =
    !!session?.user?.id || (!!internalToken && headerToken === internalToken);
  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const counters = { sent: 0, skipped: 0, failed: 0, stale: [] as string[] };

  // ─── Pass 1: eventos SEM alarme próprio → antecedência padrão do usuário ───
  // Continua usando os valores padrão [15, 30, 45, 60] min.
  for (const leadMin of STANDARD_LEAD) {
    const windowStart = new Date(now.getTime() + (leadMin - TOLERANCE_MIN) * 60_000);
    const windowEnd = new Date(now.getTime() + (leadMin + TOLERANCE_MIN) * 60_000);

    const events = await prisma.calendarEvent.findMany({
      where: {
        startAt: { gte: windowStart, lte: windowEnd },
        reminderMinutes: null,
      },
      include: eventInclude,
    });

    for (const event of events) {
      await sendForRecipients(event, buildRecipients(event), leadMin, counters);
    }
  }

  // ─── Pass 2: eventos COM alarme próprio (qualquer valor) ─────────────────
  // Busca todos os eventos com alarme no horizonte máximo e filtra pela janela
  // de tolerância em relação ao tempo restante calculado em runtime.
  const customWindowEnd = new Date(now.getTime() + (MAX_CUSTOM_LEAD_MIN + TOLERANCE_MIN) * 60_000);
  const customWindowStart = new Date(now.getTime() + (1 - TOLERANCE_MIN) * 60_000);

  const customEvents = await prisma.calendarEvent.findMany({
    where: {
      startAt: { gte: customWindowStart, lte: customWindowEnd },
      reminderMinutes: { not: null },
    },
    include: eventInclude,
  });

  for (const event of customEvents) {
    const minutesUntilStart = (event.startAt.getTime() - now.getTime()) / 60_000;
    const leadMin = event.reminderMinutes!;
    if (Math.abs(minutesUntilStart - leadMin) > TOLERANCE_MIN) continue;
    await sendForRecipients(event, buildRecipients(event), leadMin, counters);
  }

  if (counters.stale.length > 0) {
    await prisma.pushSubscription.deleteMany({
      where: { endpoint: { in: counters.stale } },
    });
  }

  return NextResponse.json({
    sent: counters.sent,
    skipped: counters.skipped,
    failed: counters.failed,
  });
}

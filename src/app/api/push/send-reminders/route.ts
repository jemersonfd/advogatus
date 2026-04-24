import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendPushNotification } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function GET() {
  const now = new Date();
  const windowStart = new Date(now.getTime() + 10 * 60 * 1000);
  const windowEnd = new Date(now.getTime() + 20 * 60 * 1000);

  const upcomingEvents = await prisma.calendarEvent.findMany({
    where: {
      startAt: {
        gte: windowStart,
        lte: windowEnd,
      },
    },
    include: {
      createdBy: {
        include: {
          pushSubscriptions: true,
        },
      },
    },
  });

  let sent = 0;
  let failed = 0;
  const staleEndpoints: string[] = [];

  for (const event of upcomingEvents) {
    const subscriptions = event.createdBy.pushSubscriptions;
    if (subscriptions.length === 0) continue;

    const startTime = event.startAt.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    });

    const payload = {
      title: event.title,
      body: `Começa às ${startTime} — em cerca de 15 minutos`,
      url: "/dashboard/agenda",
    };

    for (const sub of subscriptions) {
      const ok = await sendPushNotification(sub.endpoint, sub.p256dh, sub.auth, payload);
      if (ok) {
        sent++;
      } else {
        failed++;
        staleEndpoints.push(sub.endpoint);
      }
    }
  }

  if (staleEndpoints.length > 0) {
    await prisma.pushSubscription.deleteMany({
      where: { endpoint: { in: staleEndpoints } },
    });
  }

  return NextResponse.json({ sent, failed, events: upcomingEvents.length });
}

import { type NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { sendPushNotification } from "@/lib/push";

export const dynamic = "force-dynamic";

const ALLOWED_LEAD = [15, 30, 45, 60];
// Janela de tolerância (em minutos) para tolerar atraso na execução do job
const TOLERANCE_MIN = 2;

function fmtBR(date: Date) {
  return date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

export async function GET(req: NextRequest) {
  // Acesso restrito a usuários autenticados (evita disparo público).
  // Em ambientes com cron externo, aceitamos também um header com token interno.
  const session = await auth();
  const internalToken = process.env.INTERNAL_CRON_TOKEN;
  const headerToken = req.headers.get("x-cron-token");
  const authorized =
    !!session?.user?.id || (!!internalToken && headerToken === internalToken);
  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  let totalSent = 0;
  let totalSkipped = 0;
  let totalFailed = 0;
  const staleEndpoints: string[] = [];

  // Para cada antecedência configurável, calcula a janela de tempo correspondente
  // e busca eventos cujo início cai nessa janela.
  for (const leadMin of ALLOWED_LEAD) {
    const windowStart = new Date(now.getTime() + (leadMin - TOLERANCE_MIN) * 60_000);
    const windowEnd = new Date(now.getTime() + (leadMin + TOLERANCE_MIN) * 60_000);

    const events = await prisma.calendarEvent.findMany({
      where: {
        startAt: { gte: windowStart, lte: windowEnd },
      },
      include: {
        createdBy: {
          select: {
            id: true,
            notificationsEnabled: true,
            notificationLeadMinutes: true,
            pushSubscriptions: true,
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
              },
            },
          },
        },
      },
    });

    for (const event of events) {
      // Reúne todos os destinatários elegíveis: organizador + convidados aceitos
      type Recipient = NonNullable<typeof event.invites[number]["user"]>;
      const recipients: Recipient[] = [];
      if (event.createdBy) recipients.push(event.createdBy as Recipient);
      for (const inv of event.invites) {
        if (inv.user) recipients.push(inv.user);
      }

      // Dedupe por id (organizador pode também aparecer como convidado)
      const seen = new Set<string>();
      const unique = recipients.filter((u) => {
        if (seen.has(u.id)) return false;
        seen.add(u.id);
        return true;
      });

      for (const u of unique) {
        // Filtra apenas usuários com notificações ativas e cuja antecedência
        // efetiva bata com a janela atual. O alarme do evento tem prioridade;
        // caso não definido, cai de volta para a preferência global do usuário.
        if (!u.notificationsEnabled) {
          totalSkipped++;
          continue;
        }
        const effectiveLeadMin = event.reminderMinutes ?? u.notificationLeadMinutes;
        if (effectiveLeadMin !== leadMin) continue;

        // Dedupe atômico via índice único parcial (userId, link) WHERE type='AGENDA_REMINDER'.
        const link = `/dashboard/agenda?event=${event.id}`;
        const startTime = fmtBR(event.startAt);
        const minLabel = effectiveLeadMin === 60 ? "1 hora" : `${effectiveLeadMin} minutos`;
        const title = event.title;
        const body = `Começa às ${startTime} — em ${minLabel}`;

        try {
          // 1) Notificação in-app (sino) — falha por unique constraint = já enviado
          await prisma.notification.create({
            data: {
              userId: u.id,
              type: "AGENDA_REMINDER",
              title,
              message: body,
              link,
            },
          });
        } catch (err) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
            totalSkipped++;
            continue;
          }
          throw err;
        }

        // 2) Push para todas as assinaturas do dispositivo do usuário
        for (const sub of u.pushSubscriptions) {
          const ok = await sendPushNotification(sub.endpoint, sub.p256dh, sub.auth, {
            title,
            body,
            url: link,
          });
          if (ok) totalSent++;
          else {
            totalFailed++;
            staleEndpoints.push(sub.endpoint);
          }
        }
      }
    }
  }

  if (staleEndpoints.length > 0) {
    await prisma.pushSubscription.deleteMany({
      where: { endpoint: { in: staleEndpoints } },
    });
  }

  return NextResponse.json({ sent: totalSent, skipped: totalSkipped, failed: totalFailed });
}

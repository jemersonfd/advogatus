import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { sendPushNotification } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function POST() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const userId = session.user.id;

  // Busca o slug da empresa para montar o ícone correto
  const userRecord = await prisma.user.findUnique({
    where: { id: userId },
    select: { company: { select: { slug: true } } },
  });
  const companySlug = userRecord?.company?.slug;
  const icon = companySlug
    ? `/api/pwa/icon?slug=${encodeURIComponent(companySlug)}&size=192`
    : undefined;

  // Cria uma notificação real no banco para o polling encontrar
  const notification = await prisma.notification.create({
    data: {
      userId,
      type: "AGENDA",
      title: "✅ Teste — Jurídico Online",
      message: "Se você viu esta notificação, o sistema está funcionando!",
      link: "/dashboard/configuracoes/conta",
    },
  });

  // Também tenta enviar via FCM push (best-effort)
  const subs = await prisma.pushSubscription.findMany({ where: { userId } });
  const stale: string[] = [];
  let sent = 0;

  for (const sub of subs) {
    const ok = await sendPushNotification(sub.endpoint, sub.p256dh, sub.auth, {
      title: notification.title,
      body: notification.message,
      url: notification.link ?? "/dashboard/agenda",
      icon,
    });
    if (ok) sent++;
    else stale.push(sub.endpoint);
  }

  if (stale.length > 0) {
    await prisma.pushSubscription.deleteMany({ where: { endpoint: { in: stale } } });
  }

  // Retorna os dados da notificação para o cliente mostrar via SW imediatamente
  return NextResponse.json({
    sent,
    total: subs.length,
    notification: {
      id: notification.id,
      title: notification.title,
      message: notification.message,
      link: notification.link,
    },
  });
}

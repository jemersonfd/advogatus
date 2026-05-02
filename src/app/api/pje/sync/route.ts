import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { runSyncForProcess } from "@/app/actions/pje";
import { isInSilenceWindow } from "@/lib/pje-window";

export const dynamic = "force-dynamic";

/**
 * Cron de sincronização do DataJud.
 *
 * - Acesso restrito: header `x-cron-token` == `INTERNAL_CRON_TOKEN` OU
 *   sessão de ADMIN logada (para disparo manual a partir do dashboard).
 * - Janela de silêncio: entre 22h e 06h (horário de São Paulo) o cron
 *   NÃO consulta o DataJud (recomendação do CNJ). Nesse intervalo o
 *   endpoint responde 200 com `skipped: true` (a menos que `?force=1`
 *   venha de um ADMIN logado).
 * - Throttling: somente sincroniza processos com `nextSyncAt` no passado
 *   ou nulo, e em lotes de até 50 por execução para evitar timeout.
 */
export async function GET(req: NextRequest) {
  const session = await auth();
  const internalToken = process.env.INTERNAL_CRON_TOKEN;
  const headerToken = req.headers.get("x-cron-token");
  const isCron = !!internalToken && headerToken === internalToken;
  const isAdmin =
    !!session?.user &&
    (session.user as { role?: string }).role === "ADMIN";

  if (!isCron && !isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // `force=1` só é honrado para ADMIN logado (debug/manual a partir do
  // dashboard). Crons externos com `x-cron-token` SEMPRE respeitam a
  // janela de silêncio 22h–06h (recomendação do CNJ).
  const force = isAdmin && req.nextUrl.searchParams.get("force") === "1";
  const now = new Date();
  if (!force && isInSilenceWindow(now)) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason:
        "Janela de silêncio 22h–06h (America/Sao_Paulo). Sincronização não executada.",
    });
  }

  const due = await prisma.pjeProcess.findMany({
    where: {
      status: "ACTIVE",
      OR: [{ nextSyncAt: null }, { nextSyncAt: { lte: now } }],
    },
    orderBy: { nextSyncAt: { sort: "asc", nulls: "first" } },
    take: 50,
    select: { id: true },
  });

  let totalNew = 0;
  let okCount = 0;
  let failCount = 0;
  for (const p of due) {
    const r = await runSyncForProcess(p.id);
    if (r.ok) okCount++;
    else failCount++;
    totalNew += r.newMovements;
  }

  return NextResponse.json({
    ok: true,
    processed: due.length,
    succeeded: okCount,
    failed: failCount,
    newMovements: totalNew,
  });
}

import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { runDatajudSyncForProcess } from "@/lib/datajud-sync";
import { verifyTrackingToken } from "@/lib/judit-tracking";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

export async function POST(req: NextRequest) {
  const url = new URL(req.url);
  const processId = url.searchParams.get("process");
  const callbackTracking = url.searchParams.get("tracking") ?? "pending";
  const token = url.searchParams.get("token") ?? "";
  if (!processId || !token || !verifyTrackingToken(processId, callbackTracking, token)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const process = await prisma.process.findUnique({
    where: { id: processId },
    select: { id: true, number: true, juditTrackingId: true, juditTrackingStatus: true, juditTrackingRequesterId: true },
  });
  // Unknown/deleted subscriptions are acknowledged so Judit does not retry forever.
  if (!process || !process.juditTrackingId) return NextResponse.json({ ok: true });
  if (callbackTracking !== process.juditTrackingId) {
    return NextResponse.json({ ok: true, ignored: true });
  }
  const bodyTracking = typeof body.tracking_id === "string" ? body.tracking_id : null;
  if (bodyTracking && bodyTracking !== process.juditTrackingId) return NextResponse.json({ ok: true });
  await prisma.process.update({
    where: { id: process.id },
    data: { juditTrackingStatus: typeof body.status === "string" ? body.status : "updated", juditTrackingUpdatedAt: new Date() },
  });
  // Aguarda a persistência antes de responder: trabalho disparado sem await pode
  // ser encerrado junto com a requisição em ambientes serverless. Se o datalake
  // ainda não propagou o resultado, uma resposta temporária permite à Judit
  // reenviar o webhook; a importação é idempotente.
  const sync = await runDatajudSyncForProcess(process.id, "JUDIT", {
    cacheOnly: true,
    // Only the requester authorized when this subscription was created.
    // A later hot request on the process must not replace this context.
    requesterUserId: process.juditTrackingRequesterId ?? undefined,
  });
  // Contextos antigos sem solicitante não podem usar credenciais de terceiros.
  // A origem não conseguirá corrigir isso por retry, então reconhecemos o webhook
  // e deixamos o erro explícito no processo.
  if (sync.unavailable) {
    return NextResponse.json({ ok: false, unavailable: true, error: sync.error });
  }
  if (!sync.ok || sync.pending) {
    return NextResponse.json(
      { ok: false, retry: true },
      { status: 503, headers: { "Retry-After": "30" } },
    );
  }
  return NextResponse.json({ ok: true, processId: process.id });
}
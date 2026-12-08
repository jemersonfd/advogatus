import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { canSyncProcess, resolveProcessDataProvider } from "@/lib/process-sync-contract";
import { enrollJuditTracking } from "@/lib/judit-tracking";

export const dynamic = "force-dynamic";

async function context(id: string) {
  const session = await auth();
  if (!session?.user) return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  const user = session.user as { id: string; role: string; companyId?: string | null };
  if (![ROLES.ADMIN, ROLES.MANAGER, ROLES.USER].includes(user.role as never)) {
    return { response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  const process = await prisma.process.findUnique({
    where: { id },
    select: {
      id: true,
      companyId: true,
      number: true,
      juditTrackingId: true,
      juditTrackingStatus: true,
      dataProviderOverride: true,
      clientId: true,
      client: { select: { processDataProvider: true } },
      company: { select: { defaultDataProvider: true } },
    },
  });
  if (!process) return { response: NextResponse.json({ error: "Não encontrado" }, { status: 404 }) };
  if (!canSyncProcess(user, process.companyId)) return { response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { process, user };
}

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const result = await context(id);
  if ("response" in result) return result.response;
  const { process, user } = result;
  const provider = resolveProcessDataProvider(
    process.dataProviderOverride,
    process.client?.processDataProvider,
    process.company.defaultDataProvider,
    !!process.juditTrackingId,
    !!process.clientId
  );
  if (provider !== "JUDIT") {
    return NextResponse.json(
      { ok: false, error: "Selecione Judit como fonte deste processo antes de ativar o monitoramento recorrente." },
      { status: 400 }
    );
  }
  try {
    const tracking = await enrollJuditTracking(process.id, user.id);
    return NextResponse.json({ ok: true, trackingId: tracking.trackingId, status: tracking.status, created: tracking.created }, { status: tracking.created ? 201 : 200 });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Não foi possível configurar o monitoramento." }, { status: 400 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const result = await context(id);
  if ("response" in result) return result.response;
  return NextResponse.json(
    { ok: false, error: "O monitoramento Judit ativado é permanente e não pode ser desativado." },
    { status: 409 }
  );
}
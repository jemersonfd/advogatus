import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { runDatajudSyncForProcess } from "@/lib/datajud-sync";
import { canSyncProcess } from "@/lib/process-sync-contract";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

/** Sincronização manual de um processo individual (botão na UI). */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const user = session.user as { id: string; role: string; companyId?: string | null };
  if (
    user.role !== ROLES.ADMIN &&
    user.role !== ROLES.MANAGER &&
    user.role !== ROLES.USER
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const proc = await prisma.process.findUnique({
    where: { id },
    select: { id: true, companyId: true, tribunalAlias: true },
  });
  if (!proc) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  if (!canSyncProcess(user, proc.companyId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const result = await runDatajudSyncForProcess(proc.id, undefined, {
    requesterUserId: user.id,
  });
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error, unavailable: result.unavailable ?? false, newMovements: 0 },
      { status: 200 }
    );
  }
  return NextResponse.json({
    ok: true,
    newMovements: result.newMovements,
    provider: result.provider,
    pending: result.pending ?? false,
    pendingKind: result.pendingKind,
    pendingAttachments: result.pendingAttachments,
  });
}

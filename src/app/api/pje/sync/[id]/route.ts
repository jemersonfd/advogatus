import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { runDatajudSyncForProcess } from "@/lib/datajud-sync";

export const dynamic = "force-dynamic";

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
  if (user.role !== ROLES.ADMIN && proc.companyId !== user.companyId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!proc.tribunalAlias) {
    return NextResponse.json(
      { ok: false, error: "Processo sem CNJ válido para o DataJud.", newMovements: 0 },
      { status: 200 }
    );
  }

  const result = await runDatajudSyncForProcess(proc.id);
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error, newMovements: 0 },
      { status: 200 }
    );
  }
  return NextResponse.json({
    ok: true,
    newMovements: result.newMovements,
  });
}

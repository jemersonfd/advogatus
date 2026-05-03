import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { createPresignedDownloadUrl, deleteObject } from "@/lib/object-storage";

/**
 * GET = baixar documento (gera URL presigned).
 * - ADMIN: acesso global.
 * - MANAGER/USER: precisa ser da mesma empresa do processo.
 * - CLIENT: precisa ser o clientId do processo E a etapa precisa estar
 *   visibleToClient=true (caso contrário, não enxerga sequer a aba).
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const user = session.user as { id: string; role: string; companyId?: string | null };
  const { id } = await params;

  const doc = await prisma.processStepDocument.findUnique({
    where: { id },
    include: {
      step: {
        include: { process: { select: { companyId: true, clientId: true } } },
      },
    },
  });
  if (!doc) {
    return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
  }

  const proc = doc.step.process;
  if (user.role !== ROLES.ADMIN) {
    if (proc.companyId !== user.companyId) {
      return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
    }
    if (user.role === ROLES.CLIENT) {
      if (proc.clientId !== user.id || !doc.step.visibleToClient) {
        return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
      }
    }
  }

  try {
    const url = await createPresignedDownloadUrl(doc.objectKey);
    return NextResponse.json({ url });
  } catch (err) {
    console.error("[step-document GET]", err);
    return NextResponse.json({ error: "Falha ao gerar URL de download." }, { status: 500 });
  }
}

/**
 * DELETE = remover documento da movimentação.
 * Somente ADMIN/MANAGER/USER da empresa do processo. CLIENT recebe 403.
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const user = session.user as { id: string; role: string; companyId?: string | null };
  if (user.role === ROLES.CLIENT) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  const { id } = await params;
  const doc = await prisma.processStepDocument.findUnique({
    where: { id },
    include: { step: { include: { process: { select: { companyId: true } } } } },
  });
  if (!doc) {
    return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
  }
  if (user.role !== ROLES.ADMIN && doc.step.process.companyId !== user.companyId) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  try {
    await deleteObject(doc.objectKey);
  } catch (err) {
    // Mesmo se falhar a remoção do bucket, removemos o registro: o objeto
    // ficará órfão (limpável depois) mas a UI não pode ficar travada.
    console.error("[step-document DELETE object]", err);
  }

  await prisma.processStepDocument.delete({ where: { id } });
  return NextResponse.json({ success: true });
}

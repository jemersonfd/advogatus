import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { deleteObject } from "@/lib/object-storage";
import { ROLES } from "@/lib/roles";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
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
  const doc = await prisma.processDocument.findUnique({
    where: { id },
    include: { process: { select: { companyId: true } } },
  });

  if (!doc) {
    return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
  }
  if (user.role !== ROLES.ADMIN && doc.process.companyId !== user.companyId) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  try {
    await deleteObject(doc.objectKey);
  } catch (err) {
    console.error("[DELETE /api/process-documents/[id]]", err);
  }

  await prisma.processDocument.delete({ where: { id } });
  return NextResponse.json({ success: true });
}

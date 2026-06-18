import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { deleteObject } from "@/lib/object-storage";
import { ROLES } from "@/lib/roles";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const user = session.user as { id: string; role: string; companyId?: string | null };
  if (!user.companyId) {
    return NextResponse.json({ error: "Sem empresa vinculada." }, { status: 403 });
  }

  const { id } = await params;
  const doc = await prisma.document.findUnique({ where: { id } });

  if (!doc) {
    return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
  }

  if (doc.companyId !== user.companyId) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  // Clientes só podem excluir documentos que eles próprios enviaram
  if (user.role === ROLES.CLIENT) {
    if (doc.clientId !== user.id || doc.uploadedById !== user.id) {
      return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
    }
  }

  try {
    await deleteObject(doc.objectKey);
  } catch (err) {
    console.error("[DELETE /api/documents/[id]]", err);
  }

  await prisma.document.delete({ where: { id } });

  // Mantém badges/contadores em sincronia: o card de "Documentos" no layout do
  // cliente mostra a quantidade de docs e precisa revalidar quando algum é
  // removido. Também revalida a listagem global.
  if (doc.clientId) {
    revalidatePath(`/dashboard/clientes/${doc.clientId}`, "page");
  }
  revalidatePath("/dashboard/documentos");
  revalidatePath("/dashboard/cliente/documentos");

  return NextResponse.json({ success: true });
}

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { createPresignedUploadUrl } from "@/lib/object-storage";

const MAX_FILE_SIZE = 100 * 1024 * 1024;

/**
 * Gera URL presigned para upload de documento numa movimentação. Apenas
 * advogados (ADMIN/MANAGER/USER) da mesma empresa do processo podem subir.
 * O CLIENT recebe 403 — ele só pode baixar (visibleToClient=true).
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ stepId: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const user = session.user as { id: string; role: string; companyId?: string | null };
  if (user.role === ROLES.CLIENT) {
    return NextResponse.json({ error: "Sem permissão para enviar documentos." }, { status: 403 });
  }
  // ADMIN é global e pode não ter companyId; demais precisam de empresa vinculada.
  if (user.role !== ROLES.ADMIN && !user.companyId) {
    return NextResponse.json({ error: "Sem empresa vinculada." }, { status: 403 });
  }

  const { stepId } = await params;
  const step = await prisma.processStep.findUnique({
    where: { id: stepId },
    include: { process: { select: { companyId: true } } },
  });
  if (!step) {
    return NextResponse.json({ error: "Movimentação não encontrada." }, { status: 404 });
  }
  if (user.role !== ROLES.ADMIN && step.process.companyId !== user.companyId) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  let body: { name?: string; size?: number; mimeType?: string } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido." }, { status: 400 });
  }

  if (!body.name || typeof body.name !== "string" || !body.name.trim()) {
    return NextResponse.json({ error: "Campo 'name' obrigatório." }, { status: 400 });
  }

  if (typeof body.size === "number" && body.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "Arquivo muito grande (máximo 100 MB)." }, { status: 413 });
  }

  try {
    const { uploadUrl, objectKey, fileUrl } = await createPresignedUploadUrl();
    return NextResponse.json({ uploadUrl, objectKey, fileUrl });
  } catch (err) {
    console.error("[step-documents request-url]", err);
    return NextResponse.json({ error: "Falha ao gerar URL de upload." }, { status: 500 });
  }
}

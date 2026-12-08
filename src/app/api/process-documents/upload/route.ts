import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { uploadObjectBuffer } from "@/lib/object-storage";

const MAX_FILE_SIZE = 100 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const user = session.user as { id: string; role: string; companyId?: string | null };
  if (user.role === ROLES.CLIENT) {
    return NextResponse.json({ error: "Sem permissão para enviar documentos." }, { status: 403 });
  }
  if (user.role !== ROLES.ADMIN && !user.companyId) {
    return NextResponse.json({ error: "Sem empresa vinculada." }, { status: 403 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Body inválido." }, { status: 400 });
  }

  const file = formData.get("file") as File | null;
  if (!file) {
    return NextResponse.json({ error: "Arquivo obrigatório." }, { status: 400 });
  }
  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "Arquivo muito grande (máximo 100 MB)." }, { status: 413 });
  }

  const processId = formData.get("processId") as string | null;
  if (!processId) {
    return NextResponse.json({ error: "processId obrigatório." }, { status: 400 });
  }

  const process = await prisma.process.findUnique({
    where: { id: processId },
    select: { companyId: true },
  });
  if (!process) {
    return NextResponse.json({ error: "Processo não encontrado." }, { status: 404 });
  }
  if (user.role !== ROLES.ADMIN && process.companyId !== user.companyId) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const { objectKey, fileUrl } = await uploadObjectBuffer(
      buffer,
      file.type || "application/octet-stream",
    );
    return NextResponse.json({ objectKey, fileUrl });
  } catch (err) {
    console.error("[process-documents/upload]", err);
    return NextResponse.json({ error: "Falha ao fazer upload do arquivo." }, { status: 500 });
  }
}

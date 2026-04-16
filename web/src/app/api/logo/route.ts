import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const { role, companyId: userCompanyId } = session.user as {
    role: string;
    companyId?: string | null;
  };

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }

  const companyId = formData.get("companyId");
  const action = formData.get("action"); // "upload" | "remove"

  if (!companyId || typeof companyId !== "string") {
    return NextResponse.json({ error: "companyId obrigatório." }, { status: 400 });
  }

  // Verificar permissão
  if (role === ROLES.ADMIN) {
    const exists = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } });
    if (!exists) return NextResponse.json({ error: "Empresa não encontrada." }, { status: 404 });
  } else if (role === ROLES.MANAGER) {
    if (companyId !== userCompanyId) {
      return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
    }
  } else {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  // Remover logo
  if (action === "remove") {
    await prisma.company.update({ where: { id: companyId }, data: { logoUrl: null } });
    return NextResponse.json({ success: true, logoUrl: null });
  }

  // Upload de arquivo
  const file = formData.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "Arquivo não enviado." }, { status: 400 });
  }

  const blob = file as File;

  if (!blob.type.startsWith("image/")) {
    return NextResponse.json({ error: "Apenas imagens são aceitas." }, { status: 400 });
  }

  if (blob.size > MAX_BYTES) {
    return NextResponse.json({ error: "Imagem muito grande. Máximo 10 MB." }, { status: 413 });
  }

  const buffer = Buffer.from(await blob.arrayBuffer());
  const dataUrl = `data:${blob.type};base64,${buffer.toString("base64")}`;

  await prisma.company.update({
    where: { id: companyId },
    data: { logoUrl: dataUrl },
  });

  return NextResponse.json({ success: true, logoUrl: dataUrl });
}

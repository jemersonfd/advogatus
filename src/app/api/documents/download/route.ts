import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { createPresignedDownloadUrl } from "@/lib/object-storage";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const userCompanyId = (session.user as { companyId?: string | null }).companyId;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "id obrigatório." }, { status: 400 });
  }

  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc) {
    return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
  }

  if (doc.companyId !== userCompanyId) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  try {
    const url = await createPresignedDownloadUrl(doc.objectKey);
    return NextResponse.json({ url });
  } catch (err) {
    console.error("[download]", err);
    return NextResponse.json({ error: "Falha ao gerar URL de download." }, { status: 500 });
  }
}

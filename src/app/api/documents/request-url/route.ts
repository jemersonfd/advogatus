import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { createPresignedUploadUrl } from "@/lib/object-storage";

const MAX_FILE_SIZE = 100 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const companyId = (session.user as { companyId?: string | null }).companyId;
  if (!companyId) {
    return NextResponse.json({ error: "Sem empresa vinculada." }, { status: 403 });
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
    console.error("[request-url]", err);
    return NextResponse.json({ error: "Falha ao gerar URL de upload." }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { uploadObjectBuffer } from "@/lib/object-storage";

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

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const { objectKey, fileUrl } = await uploadObjectBuffer(
      buffer,
      file.type || "application/octet-stream",
    );
    return NextResponse.json({ objectKey, fileUrl });
  } catch (err) {
    console.error("[documents/upload]", err);
    return NextResponse.json({ error: "Falha ao fazer upload do arquivo." }, { status: 500 });
  }
}

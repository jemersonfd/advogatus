import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }

  const action = formData.get("action");

  if (action === "remove") {
    await prisma.user.update({ where: { id: session.user.id }, data: { avatarUrl: null } });
    return NextResponse.json({ success: true, avatarUrl: null });
  }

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

  await prisma.user.update({
    where: { id: session.user.id },
    data: { avatarUrl: dataUrl },
  });

  return NextResponse.json({ success: true, avatarUrl: dataUrl });
}

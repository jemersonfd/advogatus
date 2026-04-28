"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

type SessionUser = {
  id: string;
  role: string;
  companyId?: string | null;
};

async function getSessionUser(): Promise<SessionUser> {
  const session = await auth();
  if (!session?.user) throw new Error("Não autenticado.");
  return session.user as SessionUser;
}

function validateObjectKey(objectKey: string): void {
  const privateDir = process.env.PRIVATE_OBJECT_DIR;
  if (!privateDir) return;

  const normalizedDir = privateDir.startsWith("/") ? privateDir : `/${privateDir}`;
  const normalizedKey = objectKey.startsWith("/") ? objectKey : `/${objectKey}`;

  if (!normalizedKey.startsWith(normalizedDir)) {
    throw new Error("objectKey inválido: caminho não permitido.");
  }
}

export async function saveDocumentAction(data: {
  name: string;
  objectKey: string;
  fileUrl: string;
  mimeType: string;
  size: number;
  clientId?: string;
}) {
  const user = await getSessionUser();
  if (!user.companyId) throw new Error("Sem empresa vinculada.");

  validateObjectKey(data.objectKey);

  const MAX_SIZE = 100 * 1024 * 1024;
  if (data.size > MAX_SIZE) throw new Error("Arquivo muito grande (máximo 100 MB).");

  const doc = await prisma.document.create({
    data: {
      name: data.name.trim().slice(0, 255),
      objectKey: data.objectKey,
      fileUrl: data.fileUrl,
      mimeType: data.mimeType || "application/octet-stream",
      size: data.size,
      companyId: user.companyId,
      uploadedById: user.id,
      clientId: data.clientId ?? null,
    },
    select: {
      id: true,
      name: true,
      mimeType: true,
      size: true,
      createdAt: true,
      uploadedBy: { select: { name: true } },
    },
  });

  if (data.clientId) {
    revalidatePath(`/dashboard/clientes/${data.clientId}`, "layout");
  }
  revalidatePath("/dashboard/documentos");
  return doc;
}

export async function renameDocumentAction(id: string, name: string) {
  const user = await getSessionUser();
  if (!user.companyId) throw new Error("Sem empresa vinculada.");

  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc || doc.companyId !== user.companyId) throw new Error("Documento não encontrado.");

  await prisma.document.update({ where: { id }, data: { name: name.trim().slice(0, 255) } });
  revalidatePath("/dashboard/documentos");
}

export async function listDocumentsAction() {
  const user = await getSessionUser();
  if (!user.companyId) return [];

  return prisma.document.findMany({
    where: { companyId: user.companyId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      mimeType: true,
      size: true,
      createdAt: true,
      uploadedBy: { select: { name: true } },
    },
  });
}

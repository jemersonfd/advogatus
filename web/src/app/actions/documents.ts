"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { deleteObject } from "@/lib/object-storage";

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

export async function saveDocumentAction(data: {
  name: string;
  objectKey: string;
  fileUrl: string;
  mimeType: string;
  size: number;
}) {
  const user = await getSessionUser();
  if (!user.companyId) throw new Error("Sem empresa vinculada.");

  const doc = await prisma.document.create({
    data: {
      name: data.name,
      objectKey: data.objectKey,
      fileUrl: data.fileUrl,
      mimeType: data.mimeType,
      size: data.size,
      companyId: user.companyId,
      uploadedById: user.id,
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

  revalidatePath("/dashboard/documentos");
  return doc;
}

export async function renameDocumentAction(id: string, name: string) {
  const user = await getSessionUser();
  if (!user.companyId) throw new Error("Sem empresa vinculada.");

  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc || doc.companyId !== user.companyId) throw new Error("Documento não encontrado.");

  await prisma.document.update({ where: { id }, data: { name: name.trim() } });
  revalidatePath("/dashboard/documentos");
}

export async function deleteDocumentAction(id: string) {
  const user = await getSessionUser();
  if (!user.companyId) throw new Error("Sem empresa vinculada.");

  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc || doc.companyId !== user.companyId) throw new Error("Documento não encontrado.");

  try {
    await deleteObject(doc.objectKey);
  } catch (err) {
    console.error("[deleteDocument] Falha ao remover objeto do storage:", err);
  }

  await prisma.document.delete({ where: { id } });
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

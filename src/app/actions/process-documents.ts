"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";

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

export async function saveProcessDocumentAction(data: {
  name: string;
  objectKey: string;
  fileUrl: string;
  mimeType: string;
  size: number;
  processId: string;
}) {
  const user = await getSessionUser();
  if (user.role === ROLES.CLIENT) throw new Error("Sem permissão.");

  validateObjectKey(data.objectKey);

  const MAX_SIZE = 100 * 1024 * 1024;
  if (data.size > MAX_SIZE) throw new Error("Arquivo muito grande (máximo 100 MB).");

  const proc = await prisma.process.findUnique({
    where: { id: data.processId },
    select: { companyId: true },
  });
  if (!proc) throw new Error("Processo não encontrado.");
  if (user.role !== ROLES.ADMIN && proc.companyId !== user.companyId) {
    throw new Error("Sem permissão.");
  }

  const doc = await prisma.processDocument.create({
    data: {
      name: data.name.trim().slice(0, 255),
      objectKey: data.objectKey,
      fileUrl: data.fileUrl,
      mimeType: data.mimeType || "application/octet-stream",
      size: data.size,
      processId: data.processId,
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

  revalidatePath(`/dashboard/processos/${data.processId}`);
  return doc;
}

export async function deleteProcessDocumentAction(id: string) {
  const user = await getSessionUser();
  if (user.role === ROLES.CLIENT) throw new Error("Sem permissão.");

  const doc = await prisma.processDocument.findUnique({
    where: { id },
    include: { process: { select: { companyId: true } } },
  });
  if (!doc) throw new Error("Documento não encontrado.");
  if (user.role !== ROLES.ADMIN && doc.process.companyId !== user.companyId) {
    throw new Error("Sem permissão.");
  }

  await prisma.processDocument.delete({ where: { id } });
  revalidatePath(`/dashboard/processos/${doc.processId}`);
}

export async function renameProcessDocumentAction(id: string, newName: string) {
  const user = await getSessionUser();
  if (user.role === ROLES.CLIENT) throw new Error("Sem permissão.");

  const trimmed = newName.trim().slice(0, 255);
  if (!trimmed) throw new Error("Nome inválido.");

  const doc = await prisma.processDocument.findUnique({
    where: { id },
    include: { process: { select: { companyId: true } } },
  });
  if (!doc) throw new Error("Documento não encontrado.");
  if (user.role !== ROLES.ADMIN && doc.process.companyId !== user.companyId) {
    throw new Error("Sem permissão.");
  }

  await prisma.processDocument.update({ where: { id }, data: { name: trimmed } });
  revalidatePath(`/dashboard/processos/${doc.processId}`);
}

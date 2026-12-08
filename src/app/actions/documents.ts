"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { requireClient } from "@/lib/auth-helpers";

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
    revalidatePath(`/dashboard/clientes/${data.clientId}`, "page");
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

/**
 * Upload de documento pelo próprio cliente no portal.
 * clientId e companyId são derivados da sessão — nunca do payload.
 */
export async function saveClientDocumentSelf(data: {
  name: string;
  objectKey: string;
  fileUrl: string;
  mimeType: string;
  size: number;
}) {
  const session = await requireClient();
  const clientId = session.user.id;
  const companyId = (session.user as { companyId?: string | null }).companyId;
  if (!companyId) throw new Error("Sem empresa vinculada.");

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
      companyId,
      uploadedById: clientId,
      clientId,
    },
    select: {
      id: true,
      name: true,
      mimeType: true,
      size: true,
      createdAt: true,
      uploadedById: true,
      uploadedBy: { select: { name: true } },
    },
  });

  revalidatePath("/dashboard/cliente/documentos");
  return doc;
}

/**
 * Renomeia um documento no portal do cliente.
 * Só permite renomear documentos vinculados ao próprio cliente (clientId da sessão).
 */
export async function renameClientDocumentSelf(id: string, name: string) {
  const session = await requireClient();
  const clientId = session.user.id;
  const companyId = (session.user as { companyId?: string | null }).companyId;
  if (!companyId) throw new Error("Sem empresa vinculada.");

  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc || doc.companyId !== companyId || doc.clientId !== clientId) {
    throw new Error("Documento não encontrado.");
  }

  await prisma.document.update({
    where: { id },
    data: { name: name.trim().slice(0, 255) },
  });

  revalidatePath("/dashboard/cliente/documentos");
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

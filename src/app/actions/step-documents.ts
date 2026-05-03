"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";

/**
 * Cria o registro de ProcessStepDocument após o upload presigned ter sido
 * concluído pelo cliente. Devolve o doc serializado para a UI inserir
 * imediatamente sem precisar refetch.
 */
export async function saveStepDocument(input: {
  stepId: string;
  name: string;
  objectKey: string;
  fileUrl: string;
  mimeType: string;
  size: number;
}) {
  const session = await auth();
  if (!session?.user) throw new Error("Não autenticado.");

  const user = session.user as { id: string; role: string; companyId?: string | null };
  if (user.role === ROLES.CLIENT) throw new Error("Sem permissão para enviar documentos.");
  // ADMIN é global; demais precisam de empresa.
  if (user.role !== ROLES.ADMIN && !user.companyId) throw new Error("Sem empresa vinculada.");

  const step = await prisma.processStep.findUnique({
    where: { id: input.stepId },
    include: { process: { select: { id: true, companyId: true } } },
  });
  if (!step) throw new Error("Movimentação não encontrada.");
  if (user.role !== ROLES.ADMIN && step.process.companyId !== user.companyId) {
    throw new Error("Sem permissão.");
  }

  const doc = await prisma.processStepDocument.create({
    data: {
      stepId: input.stepId,
      name: input.name,
      objectKey: input.objectKey,
      fileUrl: input.fileUrl,
      mimeType: input.mimeType,
      size: input.size,
      uploadedById: user.id,
    },
    include: { uploadedBy: { select: { name: true } } },
  });

  revalidatePath(`/dashboard/processos/${step.process.id}`);

  return {
    id: doc.id,
    name: doc.name,
    mimeType: doc.mimeType,
    size: doc.size,
    createdAt: doc.createdAt.toISOString(),
    uploadedByName: doc.uploadedBy?.name ?? null,
  };
}

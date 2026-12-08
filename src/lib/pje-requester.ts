import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { processPjeRequesterCustomerKey } from "@/lib/process-assignees";

/**
 * Resolves a PJe credential only for the authenticated requester supplied by
 * trusted server code. Never searches or falls back to another office user.
 */
export async function requirePjeRequesterCredential(
  requesterUserId: string | null | undefined,
  companyId: string,
): Promise<{ userId: string; customerKey: string }> {
  if (!requesterUserId) {
    throw new Error("Consulta PJe indisponível: não há solicitante autenticado registrado.");
  }

  const requester = await prisma.user.findFirst({
    where: {
      id: requesterUserId,
      companyId,
      role: { in: [ROLES.MANAGER, ROLES.USER] },
    },
    select: {
      id: true,
      companyId: true,
      role: true,
      pjeCredential: {
        select: { companyId: true, customerKey: true, status: true },
      },
    },
  });
  if (!requester) {
    throw new Error("Consulta PJe indisponível: o solicitante autenticado não pertence a este escritório ou não tem permissão.");
  }

  const customerKey = processPjeRequesterCustomerKey(requester, companyId);
  if (!customerKey) {
    throw new Error("Consulta PJe indisponível: configure uma credencial PJe válida para o usuário logado neste escritório.");
  }
  return { userId: requester.id, customerKey };
}

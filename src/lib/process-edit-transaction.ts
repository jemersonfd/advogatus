import { Prisma } from "@prisma/client";
import { assertValidProcessAssignees } from "./process-assignees";
import { assertProcessManagementAccess } from "./process-form-values";

type EditInput = {
  processId: string;
  actorId: string;
  targetCompanyId?: string;
  assigneeIds: string[];
  otherUserIds?: string[];
};

/**
 * Lock order: companies (sorted) → the process → users (sorted).
 * The first company-only read is a lock hint, NEVER a mutation-plan snapshot.
 * Everything editable is read again after acquiring the process lock.
 */
export async function lockAndReadProcessForEdit(tx: Prisma.TransactionClient, input: EditInput) {
  assertValidProcessAssignees(input.assigneeIds, input.assigneeIds);
  const hint = await tx.process.findUnique({
    where: { id: input.processId }, select: { companyId: true },
  });
  if (!hint) throw new Error("Processo não encontrado");
  const targetCompanyId = input.targetCompanyId || hint.companyId;
  const companyIds = [...new Set([hint.companyId, targetCompanyId])].sort();
  const companies = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Company" WHERE "id" IN (${Prisma.join(companyIds)})
    ORDER BY "id" FOR SHARE
  `;
  if (companies.length !== companyIds.length) throw new Error("Escritório de destino não encontrado");

  const locked = await tx.$queryRaw<{ id: string; companyId: string }[]>`
    SELECT "id", "companyId" FROM "Process" WHERE "id" = ${input.processId} FOR UPDATE
  `;
  if (!locked.length) throw new Error("Processo não encontrado");
  if (locked[0].companyId !== hint.companyId) {
    throw new Error("O escritório do processo mudou durante a edição. Reabra o processo antes de salvar.");
  }

  const userIds = [...new Set([
    input.actorId, ...input.assigneeIds, ...(input.otherUserIds ?? []),
  ].filter(Boolean))].sort();
  const users = await tx.$queryRaw<{ id: string; role: string; companyId: string | null }[]>`
    SELECT "id", "role", "companyId" FROM "User" WHERE "id" IN (${Prisma.join(userIds)})
    ORDER BY "id" FOR SHARE
  `;
  const actor = users.find(({ id }) => id === input.actorId);
  if (!actor) throw new Error("Solicitante não encontrado");
  assertProcessManagementAccess(actor.role, actor.companyId, locked[0].companyId);
  if (targetCompanyId !== locked[0].companyId && actor.role !== "ADMIN") {
    throw new Error("Somente Admin pode transferir processos entre escritórios");
  }
  assertValidProcessAssignees(input.assigneeIds, users
    .filter(({ role, companyId }) => companyId === targetCompanyId && ["MANAGER", "USER"].includes(role))
    .map(({ id }) => id));

  const existing = await tx.process.findUnique({
    where: { id: input.processId },
    include: {
      client: { select: { processDataProvider: true } },
      company: { select: { defaultDataProvider: true } },
      assignees: { select: { userId: true } },
      interestedClients: { select: { userId: true } },
      parties: true,
      subjects: true,
      priorities: true,
      hearings: { select: { id: true } },
    },
  });
  if (!existing) throw new Error("Processo não encontrado");
  if (existing.groupId && targetCompanyId !== existing.companyId) {
    throw new Error("Desvincule o processo do agrupamento antes de transferi-lo para outro escritório.");
  }
  return { existing, targetCompanyId };
}

/** Must follow lockAndReadProcessForEdit in the same transaction. */
export async function applyCurrentProcessAssigneeSet(
  tx: Prisma.TransactionClient,
  processId: string,
  requestedIds: string[],
) {
  assertValidProcessAssignees(requestedIds, requestedIds);
  const current = await tx.processAssignee.findMany({
    where: { processId }, select: { userId: true },
  });
  const selected = new Set(requestedIds);
  const existing = new Set(current.map(({ userId }) => userId));
  const removed = current.map(({ userId }) => userId).filter((id) => !selected.has(id));
  const added = requestedIds.filter((id) => !existing.has(id));
  // Add first; retained assignees and their representations are never recreated.
  if (added.length) {
    await tx.processAssignee.createMany({
      data: added.map((userId) => ({ processId, userId })),
    });
  }
  if (removed.length) {
    await tx.processAssignee.deleteMany({ where: { processId, userId: { in: removed } } });
  }
  if (await tx.processAssignee.count({ where: { processId } }) === 0) {
    throw new Error("Selecione ao menos um advogado responsável.");
  }
}

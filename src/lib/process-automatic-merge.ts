import { Prisma } from "@prisma/client";
import { normalizeClientDocument, linkClientProcessMatchesInTransaction } from "./client-process-matching";
import { inferProcessPhase } from "./process-phase-inference";

export type ProcessMergeBatchInput = { companyId?: string; afterId?: string };
export type ProcessMergeBatchResult = {
  processed: number; phasesAssigned: number; clientsLinked: number;
  phasesPreserved: number; phasesUnknown: number; ambiguousClients: number;
  nextCursor: string | null; done: boolean;
};

async function officeContext(tx: Prisma.TransactionClient, actorId: string, companyId?: string) {
  const actor = await tx.user.findUnique({ where: { id: actorId }, select: { role: true, companyId: true } });
  if (!actor || !["ADMIN", "MANAGER", "USER"].includes(actor.role)) throw new Error("Sem permissão para atualizar processos.");
  const office = companyId || actor.companyId;
  if (!office || (actor.role !== "ADMIN" && actor.companyId !== office)) throw new Error("Escritório inválido.");
  return office;
}

/** Batch cursor is only a position, never authority: roster, documents and scope are read again under locks. */
export async function runProcessMergeBatchInTransaction(
  tx: Prisma.TransactionClient, actorId: string, input: ProcessMergeBatchInput = {},
): Promise<ProcessMergeBatchResult> {
  const office = await officeContext(tx, actorId, input.companyId);
  await tx.$queryRaw`SELECT "id" FROM "Company" WHERE "id" = ${office} FOR SHARE`;
  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Process" WHERE "companyId" = ${office}
      ${input.afterId ? Prisma.sql`AND "id" > ${input.afterId}` : Prisma.empty}
    ORDER BY "id" LIMIT 25 FOR UPDATE`;
  const counts = { processed: locked.length, phasesAssigned: 0, clientsLinked: 0,
    phasesPreserved: 0, phasesUnknown: 0, ambiguousClients: 0 };
  if (!locked.length) return { ...counts, nextCursor: null, done: true };
  const processIds = locked.map(p => p.id);
  const [rosterHint, assignees] = await Promise.all([
    tx.user.findMany({ where: { companyId: office }, select: { id: true } }),
    tx.processAssignee.findMany({ where: { processId: { in: processIds } }, select: { userId: true } }),
  ]);
  const userIds = [...new Set([actorId, ...rosterHint.map(u => u.id), ...assignees.map(a => a.userId)])].sort();
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" IN (${Prisma.join(userIds)}) ORDER BY "id" FOR SHARE`;
  if (await officeContext(tx, actorId, input.companyId) !== office) throw new Error("O escritório mudou. Reinicie a atualização.");
  const roster = await tx.user.findMany({
    where: { id: { in: userIds }, companyId: office }, select: { id: true, role: true, cpfCnpj: true },
  });
  const lawyers = new Set(roster.filter(u => u.role === "MANAGER" || u.role === "USER").map(u => u.id));
  const clientsByDocument = new Map<string, string[]>();
  for (const client of roster.filter(u => u.role === "CLIENT")) {
    const document = normalizeClientDocument(client.cpfCnpj);
    if (!document) continue;
    clientsByDocument.set(document, [...(clientsByDocument.get(document) ?? []), client.id]);
  }
  const processes = await tx.process.findMany({
    where: { id: { in: processIds }, companyId: office }, orderBy: { id: "asc" },
    select: {
      id: true, phase: true, caseClassDescription: true, providerMetadata: true,
      lastMovementText: true, lastMovementAt: true,
      steps: { select: { title: true, occurredAt: true } },
      parties: { select: { document: true, internalLawyerRepresentations: { select: { userId: true } } } },
    },
  });
  for (const process of processes) {
    if (process.phase?.trim()) counts.phasesPreserved++;
    else {
      const phase = inferProcessPhase(process);
      if (phase) {
        await tx.process.update({ where: { id: process.id }, data: { phase } });
        counts.phasesAssigned++;
      } else counts.phasesUnknown++;
    }
    const documents = new Set(process.parties
      .filter(p => p.internalLawyerRepresentations.some(r => lawyers.has(r.userId)))
      .map(p => normalizeClientDocument(p.document)).filter((d): d is string => !!d));
    for (const document of [...documents].sort()) {
      const clients = clientsByDocument.get(document) ?? [];
      if (clients.length > 1) { counts.ambiguousClients++; continue; }
      if (!clients.length) continue;
      const result = await linkClientProcessMatchesInTransaction(tx, actorId, {
        clientId: clients[0], processIds: [process.id], expectedDocument: document,
      }, true);
      counts.clientsLinked += result.linked;
    }
  }
  const nextCursor = locked[locked.length - 1].id;
  const remaining = await tx.process.findFirst({
    where: { companyId: office, id: { gt: nextCursor } }, select: { id: true },
  });
  return { ...counts, nextCursor: remaining ? nextCursor : null, done: !remaining };
}

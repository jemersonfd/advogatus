import { Prisma } from "@prisma/client";
import { resolveProcessDataProvider } from "./process-sync-contract";

export function normalizeClientDocument(value: string | null | undefined): string | null {
  const normalized = (value ?? "").trim().replace(/^(CPF|CNPJ)\s*:?\s*/i, "").replace(/[\s./-]/g, "");
  return /^(?:\d{11}|\d{14})$/.test(normalized) && !/^(\d)\1+$/.test(normalized) ? normalized : null;
}

export type ClientProcessMatch = {
  id: string; title: string; number: string | null; tribunal: string | null;
  primaryClientName: string | null;
  linkType: "NONE" | "PRIMARY" | "INTERESTED";
  wouldLinkAs: "PRIMARY" | "INTERESTED";
  matchedParties: { name: string; pole: string; proceduralRole: string | null }[];
};
export type ClientProcessMatchSearch = {
  client: { id: string; name: string; cpfCnpj: string; normalizedDocument: string };
  matches: ClientProcessMatch[]; total: number; page: number; pageSize: number;
};

async function context(tx: Prisma.TransactionClient, actorId: string, clientId: string, lockUsers = true) {
  if (lockUsers) {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" IN (${Prisma.join([...new Set([actorId, clientId])].sort())}) ORDER BY "id" FOR SHARE`;
  }
  const [actor, client] = await Promise.all([
    tx.user.findUnique({ where: { id: actorId }, select: { role: true, companyId: true } }),
    tx.user.findUnique({ where: { id: clientId }, select: { id: true, name: true, role: true, companyId: true, cpfCnpj: true, processDataProvider: true } }),
  ]);
  if (!actor || !["ADMIN", "MANAGER", "USER"].includes(actor.role)) throw new Error("Sem permissão para vincular processos.");
  if (!client || client.role !== "CLIENT" || !client.companyId ||
    (actor.role !== "ADMIN" && actor.companyId !== client.companyId)) throw new Error("Cliente não encontrado neste escritório.");
  const document = normalizeClientDocument(client.cpfCnpj);
  if (!document) throw new Error("Cadastre um CPF ou CNPJ completo para este cliente antes de buscar processos.");
  return { client, document };
}

async function matchingIds(tx: Prisma.TransactionClient, companyId: string, document: string, representedOnly = false) {
  return tx.$queryRaw<{ id: string }[]>`
    SELECT DISTINCT p."id", p."createdAt" FROM "Process" p
    JOIN "ProcessParty" pp ON pp."processId" = p."id"
    WHERE p."companyId" = ${companyId}
      AND regexp_replace(regexp_replace(trim(pp."document"), '^(CPF|CNPJ)[[:space:]]*:?[[:space:]]*', '', 'i'), '[[:space:]./-]', '', 'g') = ${document}
      ${representedOnly ? Prisma.sql`AND EXISTS (
        SELECT 1 FROM "ProcessPartyInternalLawyer" r
        JOIN "User" u ON u."id" = r."userId"
        WHERE r."processId" = p."id" AND r."partyId" = pp."id"
          AND u."companyId" = p."companyId" AND u."role" IN ('USER', 'MANAGER')
      )` : Prisma.empty}
    ORDER BY p."createdAt" DESC, p."id"
  `;
}

export async function searchClientProcessMatchesInTransaction(
  tx: Prisma.TransactionClient, actorId: string, clientId: string, page = 1,
): Promise<ClientProcessMatchSearch> {
  const { client, document } = await context(tx, actorId, clientId);
  const ids = await matchingIds(tx, client.companyId!, document);
  const pageSize = 50;
  page = Math.max(1, Math.min(Math.ceil(ids.length / pageSize) || 1, Math.floor(page) || 1));
  const pageIds = ids.slice((page - 1) * pageSize, page * pageSize).map(({ id }) => id);
  const processes = await tx.process.findMany({
    where: { id: { in: pageIds }, companyId: client.companyId! },
    include: { client: { select: { name: true } }, interestedClients: { where: { userId: clientId } }, parties: true },
  });
  const byId = new Map(processes.map(p => [p.id, p]));
  return {
    client: { id: client.id, name: client.name, cpfCnpj: client.cpfCnpj!, normalizedDocument: document },
    total: ids.length, page, pageSize,
    matches: pageIds.flatMap(id => {
      const p = byId.get(id);
      if (!p) return [];
      return [{
        id, title: p.title, number: p.number, tribunal: p.tribunal,
        primaryClientName: p.client?.name ?? null,
        linkType: p.clientId === clientId ? "PRIMARY" as const : p.interestedClients.length ? "INTERESTED" as const : "NONE" as const,
        wouldLinkAs: p.clientId ? "INTERESTED" as const : "PRIMARY" as const,
        matchedParties: p.parties.filter(party => normalizeClientDocument(party.document) === document)
          .map(({ name, pole, proceduralRole }) => ({ name, pole, proceduralRole })),
      }];
    }),
  };
}

export async function linkClientProcessMatchesInTransaction(
  tx: Prisma.TransactionClient, actorId: string,
  input: { clientId: string; processIds: string[]; expectedDocument: string },
  representedOnly = false,
) {
  const ids = [...new Set(input.processIds)].sort();
  if (!ids.length || ids.length > 100) throw new Error("Selecione entre 1 e 100 processos.");
  // Same lock order as process editing: company → processes → users.
  const hint = await tx.user.findUnique({ where: { id: input.clientId }, select: { companyId: true } });
  if (!hint?.companyId) throw new Error("Cliente sem escritório.");
  await tx.$queryRaw`SELECT "id" FROM "Company" WHERE "id" = ${hint.companyId} FOR SHARE`;
  const locked = await tx.$queryRaw<{ id: string; companyId: string }[]>`
    SELECT "id", "companyId" FROM "Process" WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE
  `;
  const { client, document } = await context(tx, actorId, input.clientId);
  if (client.companyId !== hint.companyId || input.expectedDocument !== document) throw new Error("Os dados do cliente mudaram. Faça uma nova busca.");
  if (locked.length !== ids.length || locked.some(p => p.companyId !== client.companyId)) throw new Error("Processo não encontrado neste escritório.");
  const matches = new Set((await matchingIds(tx, client.companyId!, document, representedOnly)).map(p => p.id));
  if (ids.some(id => !matches.has(id))) throw new Error("Um processo não corresponde mais ao CPF/CNPJ. Faça uma nova busca.");
  const processes = await tx.process.findMany({
    where: { id: { in: ids } },
    include: { interestedClients: { where: { userId: client.id } }, company: { select: { defaultDataProvider: true } } },
  });
  let primary = 0, interested = 0, alreadyLinked = 0;
  for (const p of processes) {
    if (p.clientId === client.id || p.interestedClients.length) { alreadyLinked++; continue; }
    if (p.clientId) {
      await tx.processInterested.create({ data: { processId: p.id, userId: client.id } });
      interested++;
    } else {
      // Linking must not silently switch providers or activate monitoring.
      const before = resolveProcessDataProvider(p.dataProviderOverride, null, p.company.defaultDataProvider, !!p.juditTrackingId, false);
      const after = resolveProcessDataProvider(p.dataProviderOverride, client.processDataProvider, p.company.defaultDataProvider, !!p.juditTrackingId, true);
      await tx.process.update({
        where: { id: p.id },
        data: { clientId: client.id, ...(before !== after ? { dataProviderOverride: before } : {}) },
      });
      primary++;
    }
  }
  return { linked: primary + interested, primary, interested, alreadyLinked };
}

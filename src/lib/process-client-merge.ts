import { Prisma } from "@prisma/client";
import { linkClientProcessMatchesInTransaction } from "./client-process-matching";

export type ProcessClientMergeChoice = { processId: string; clientId: string; expectedDocument: string };
export type ProcessClientMergeMatch = ProcessClientMergeChoice & {
  processTitle: string; processNumber: string | null; clientName: string;
  primaryClientName: string | null; lawyers: string;
};

async function officeContext(tx: Prisma.TransactionClient, actorId: string, companyId?: string) {
  const actor = await tx.user.findUnique({ where: { id: actorId }, select: { companyId: true, role: true } });
  if (!actor || !["ADMIN", "MANAGER", "USER"].includes(actor.role)) throw new Error("Sem permissão para vincular clientes.");
  const office = companyId || actor.companyId;
  if (!office || (actor.role !== "ADMIN" && office !== actor.companyId)) throw new Error("Escritório inválido.");
  return office;
}

export async function searchProcessClientMergeInTransaction(
  tx: Prisma.TransactionClient, actorId: string, input: { companyId?: string; page?: number },
) {
  const companyId = await officeContext(tx, actorId, input.companyId);
  const page = input.page ?? 1;
  const normalize = (column: Prisma.Sql) => Prisma.sql`regexp_replace(regexp_replace(trim(${column}),
    '^(CPF|CNPJ)[[:space:]]*:?[[:space:]]*', '', 'i'), '[[:space:]./-]', '', 'g')`;
  const partyDoc = normalize(Prisma.sql`pp."document"`);
  const clientDoc = normalize(Prisma.sql`c."cpfCnpj"`);
  const rows = await tx.$queryRaw<ProcessClientMergeMatch[]>`
    SELECT p."id" AS "processId", c."id" AS "clientId", ${clientDoc} AS "expectedDocument",
      p."title" AS "processTitle", p."number" AS "processNumber", c."name" AS "clientName",
      primary_client."name" AS "primaryClientName", string_agg(DISTINCT u."name", ', ' ORDER BY u."name") AS "lawyers"
    FROM "Process" p
    JOIN "ProcessParty" pp ON pp."processId" = p."id"
    JOIN "ProcessPartyInternalLawyer" r ON r."processId" = p."id" AND r."partyId" = pp."id"
    JOIN "ProcessAssignee" a ON a."processId" = p."id" AND a."userId" = r."userId"
    JOIN "User" u ON u."id" = a."userId" AND u."companyId" = p."companyId" AND u."role" IN ('USER', 'MANAGER')
    JOIN "User" c ON c."companyId" = p."companyId" AND c."role" = 'CLIENT' AND ${clientDoc} = ${partyDoc}
    LEFT JOIN "User" primary_client ON primary_client."id" = p."clientId"
    WHERE p."companyId" = ${companyId}
      AND ${clientDoc} ~ '^(?:[0-9]{11}|[0-9]{14})$' AND ${clientDoc} !~ '^([0-9])\\1+$'
      AND (p."clientId" IS NULL OR p."clientId" <> c."id")
      AND NOT EXISTS (SELECT 1 FROM "ProcessInterested" i WHERE i."processId" = p."id" AND i."userId" = c."id")
    GROUP BY p."id", c."id", primary_client."name"
    ORDER BY p."id", c."id"
    LIMIT 51 OFFSET ${(page - 1) * 50}
  `;
  return { matches: rows.slice(0, 50), page, hasMore: rows.length > 50 };
}

export async function commitProcessClientMergeInTransaction(
  tx: Prisma.TransactionClient, actorId: string,
  input: { companyId?: string; matches: ProcessClientMergeChoice[] },
) {
  const office = await officeContext(tx, actorId, input.companyId);
  if (!input.matches.length || input.matches.length > 50) throw new Error("Selecione entre 1 e 50 vínculos.");
  // Serialize with process editors: office → sorted processes → sorted users.
  await tx.$queryRaw`SELECT "id" FROM "Company" WHERE "id" = ${office} FOR SHARE`;
  const processIds = [...new Set(input.matches.map(m => m.processId))].sort();
  const processes = await tx.$queryRaw<{ id: string; companyId: string }[]>`
    SELECT "id", "companyId" FROM "Process" WHERE "id" IN (${Prisma.join(processIds)}) ORDER BY "id" FOR UPDATE`;
  if (processes.length !== processIds.length || processes.some(p => p.companyId !== office)) throw new Error("Processo não encontrado neste escritório.");
  const clientIds = [...new Set(input.matches.map(m => m.clientId))].sort();
  const representatives = await tx.processAssignee.findMany({ where: { processId: { in: processIds } }, select: { userId: true } });
  const userIds = [...new Set([actorId, ...clientIds, ...representatives.map(r => r.userId)])].sort();
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" IN (${Prisma.join(userIds)}) ORDER BY "id" FOR SHARE`;
  if (await officeContext(tx, actorId, input.companyId) !== office) throw new Error("O escritório mudou. Faça uma nova busca.");
  const clients = await tx.user.findMany({ where: { id: { in: clientIds }, role: "CLIENT", companyId: office }, select: { id: true } });
  if (clients.length !== clientIds.length) throw new Error("Cliente não encontrado neste escritório.");
  let linked = 0;
  for (const match of input.matches) {
    const result = await linkClientProcessMatchesInTransaction(tx, actorId, {
      clientId: match.clientId, processIds: [match.processId], expectedDocument: match.expectedDocument,
    }, true);
    linked += result.linked;
  }
  return { linked };
}

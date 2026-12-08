import { Prisma } from "@prisma/client";
import { judicialGrade, type ProcessGroupMember, type ProcessGroupingData, type SaveProcessGroupInput } from "./process-group-types";

const include = {
  client: { select: { name: true } },
  assignees: { include: { user: { select: { name: true } } } },
  _count: { select: { steps: true, hearings: true, processDocuments: true } },
} satisfies Prisma.ProcessInclude;
type Record = Prisma.ProcessGetPayload<{ include: typeof include }>;
const cnj = (v: string | null) => (v ?? "").replace(/[.\s/-]/g, "");

function member(p: Record): ProcessGroupMember {
  const legacy = p.providerMetadata as { Grau?: string } | null;
  const grade = judicialGrade(p.courtInstance || legacy?.Grau);
  return {
    id: p.id, title: p.title, number: p.number, tribunal: p.tribunal, grade,
    caseClass: p.caseClassDescription, label: p.groupLabel || grade || "Grau não informado",
    kind: p.groupKind === "OVERLAP" ? "OVERLAP" : p.groupKind === "TRAMITATION" ? "TRAMITATION" : null,
    movements: p._count.steps, hearings: p._count.hearings, documents: p._count.processDocuments,
    clientName: p.client?.name ?? null, responsibleNames: p.assignees.map(a => a.user.name),
    groupId: p.groupId,
  };
}

async function authorized(tx: Prisma.TransactionClient, actorId: string, processId: string) {
  const actor = await tx.user.findUnique({ where: { id: actorId }, select: { role: true, companyId: true } });
  const p = await tx.process.findUnique({ where: { id: processId }, include });
  if (!actor || !["ADMIN", "MANAGER", "USER"].includes(actor.role) ||
    !p || (actor.role !== "ADMIN" && actor.companyId !== p.companyId)) {
    throw new Error("Processo não encontrado ou sem permissão neste escritório.");
  }
  return p;
}

export async function readProcessGrouping(tx: Prisma.TransactionClient, actorId: string, processId: string): Promise<ProcessGroupingData> {
  const p = await authorized(tx, actorId, processId);
  const group = p.groupId ? await tx.processGroup.findFirst({
    where: { id: p.groupId, companyId: p.companyId },
    include: { processes: { where: { companyId: p.companyId }, include, orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
  }) : null;
  return {
    anchor: member(p),
    group: group ? { id: group.id, title: group.title, revision: group.updatedAt.toISOString(), members: group.processes.map(member) } : null,
  };
}

export async function findProcessGroupCandidates(tx: Prisma.TransactionClient, actorId: string, processId: string, query = "") {
  const p = await authorized(tx, actorId, processId);
  const hint = cnj(p.number);
  const queryNumber = cnj(query);
  const formattedQuery = queryNumber.replace(/^(\d{7})(\d{2})(\d{4})(\d)(\d{2})(\d{4})$/, "$1-$2.$3.$4.$5.$6");
  // Never use title similarity to automatically group. Text search is manual discovery.
  const rows = await tx.process.findMany({
    where: { companyId: p.companyId, id: { not: p.id },
      ...(query.trim() ? { OR: [
        { title: { contains: query.trim(), mode: "insensitive" as const } },
        { number: { contains: query.trim(), mode: "insensitive" as const } },
        ...(queryNumber.length === 20 ? [{ number: { in: [queryNumber, formattedQuery] } }] : []),
      ] } : {}),
    }, include, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const selected = rows.filter(other => query.trim() || (hint.length === 20 && (
    cnj(other.number) === hint || cnj(other.referenceProcessNumber) === hint ||
    (!!p.referenceProcessNumber && cnj(p.referenceProcessNumber) === cnj(other.number))
  )));
  return selected.slice(0, 100).map(other => ({
    ...member(other),
    reason: hint.length === 20 && cnj(other.number) === hint
      ? "Mesmo CNJ; confira grau e possível sobreposição"
      : "Seleção manual ou referência; confira a natureza da relação",
  }));
}

async function lockOffice(tx: Prisma.TransactionClient, actorId: string, processId: string) {
  const hint = await authorized(tx, actorId, processId);
  // Short office lock serializes membership edits, including add/remove on different anchors.
  // It also conflicts with the company SHARE lock used by ordinary process editing.
  await tx.$queryRaw`SELECT "id" FROM "Company" WHERE "id" = ${hint.companyId} FOR UPDATE`;
  const p = await authorized(tx, actorId, processId);
  if (p.companyId !== hint.companyId) throw new Error("O escritório mudou. Reabra o processo.");
  return p;
}

async function lockRecordsAndActor(tx: Prisma.TransactionClient, actorId: string, ids: string[]) {
  await tx.$queryRaw`SELECT "id" FROM "Process" WHERE "id" IN (${Prisma.join([...new Set(ids)].sort())}) ORDER BY "id" FOR UPDATE`;
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${actorId} FOR SHARE`;
}

export async function saveProcessGroupInTransaction(tx: Prisma.TransactionClient, actorId: string, input: SaveProcessGroupInput) {
  const p = await lockOffice(tx, actorId, input.anchorProcessId);
  if (p.groupId !== input.expectedGroupId) throw new Error("O agrupamento mudou. Atualize a página.");
  const group = p.groupId ? await tx.processGroup.findUnique({ where: { id: p.groupId }, include: { processes: { select: { id: true } } } }) : null;
  if (group && (group.companyId !== p.companyId || group.updatedAt.toISOString() !== input.expectedRevision)) throw new Error("O agrupamento mudou. Atualize a página.");
  const ids = input.members.map(m => m.processId);
  if (ids.length < 2 || ids.length > 50 || new Set(ids).size !== ids.length || !ids.includes(p.id)) throw new Error("Selecione de 2 a 50 registros distintos, incluindo o processo atual.");
  if (!input.title.trim() || input.title.length > 300 || input.members.some(m => !["TRAMITATION", "OVERLAP"].includes(m.kind) || m.label.length > 100)) throw new Error("Informe título, tipo e rótulos válidos.");
  await lockRecordsAndActor(tx, actorId, [...ids, ...(group?.processes.map(p => p.id) ?? [])]);
  await authorized(tx, actorId, p.id);
  const processes = await tx.process.findMany({ where: { id: { in: ids }, companyId: p.companyId } });
  if (processes.length !== ids.length) throw new Error("Um registro não pertence a este escritório.");
  if (processes.some(record => record.groupId && record.groupId !== p.groupId)) throw new Error("Um registro já está em outro agrupamento. Desvincule-o antes.");
  const saved = group
    ? await tx.processGroup.update({ where: { id: group.id }, data: { title: input.title.trim(), updatedAt: new Date(Math.max(Date.now(), group.updatedAt.getTime() + 1)) } })
    : await tx.processGroup.create({ data: { companyId: p.companyId, title: input.title.trim() } });
  if (group) await tx.process.updateMany({
    where: { groupId: group.id, id: { notIn: ids } },
    data: { groupId: null, groupLabel: null, groupKind: null },
  });
  for (const m of input.members) {
    await tx.process.update({ where: { id: m.processId },
      data: { groupId: saved.id, groupLabel: m.label.trim() || null, groupKind: m.kind } });
  }
  return { groupId: saved.id, members: ids.length };
}

export async function detachProcessGroupInTransaction(
  tx: Prisma.TransactionClient, actorId: string,
  input: { processId: string; expectedGroupId: string; expectedRevision: string },
) {
  const p = await lockOffice(tx, actorId, input.processId);
  const group = await tx.processGroup.findFirst({
    where: { id: input.expectedGroupId, companyId: p.companyId },
    include: { processes: { select: { id: true } } },
  });
  if (!group || p.groupId !== group.id || group.updatedAt.toISOString() !== input.expectedRevision) throw new Error("O agrupamento mudou. Atualize a página.");
  await lockRecordsAndActor(tx, actorId, group.processes.map(p => p.id));
  await authorized(tx, actorId, p.id);
  await tx.process.update({ where: { id: p.id }, data: { groupId: null, groupLabel: null, groupKind: null } });
  if (group.processes.length <= 2) {
    await tx.process.updateMany({ where: { groupId: group.id }, data: { groupId: null, groupLabel: null, groupKind: null } });
    await tx.processGroup.delete({ where: { id: group.id } });
  } else {
    await tx.processGroup.update({ where: { id: group.id }, data: { updatedAt: new Date(Math.max(Date.now(), group.updatedAt.getTime() + 1)) } });
  }
  return { detached: true };
}

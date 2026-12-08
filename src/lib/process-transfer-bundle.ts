import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";

/** Data only: never contains accounts, passwords, provider keys or running jobs. */
export const transferProcessFields = [
  "title", "number", "description", "status", "legalArea", "caseValue",
  "judgmentValue", "phase", "risk", "tribunal", "vara", "distributedAt",
  "lastDistributionAt", "jurisdiction", "caseClassCode", "caseClassDescription",
  "caseClassAbbreviation", "autuationAt", "lastMovementAt", "lastMovementText",
  "secretJustice", "digitalCourt", "legalAidRequested", "legalAidGranted",
  "tutelaLiminar", "judicialPosition", "competence", "rapporteur", "collegiateBody",
  "referenceProcessNumber", "pjeAssuntos", "judicialBody", "courtInstance",
  "pjeFormato", "pjeSistema", "confidentialityLevel", "filingDate",
  "createdAt",
] as const;
export const transferDateFields = new Set([
  "distributedAt", "lastDistributionAt", "autuationAt", "lastMovementAt", "filingDate", "createdAt",
]);
export type TransferValue = string | number | boolean | null;
export type TransferData = Record<string, TransferValue>;
export type TransferEntity = { sourceId: string; data: TransferData };
export type TransferDocument = TransferEntity & { objectKey: string; fileUrl: string; uploadedById: string };
export type TransferRecord = {
  sourceId: string;
  companyId: string;
  data: TransferData;
  legacyJudicialMetadata: Record<string, string>;
  assigneeIds: string[];
  clientId: string | null;
  interestedClientIds: string[];
  parties: (TransferEntity & { internalUserIds: string[]; externalLawyerIds: string[] })[];
  externalLawyers: TransferEntity[];
  subjects: TransferEntity[];
  priorities: TransferEntity[];
  hearings: TransferEntity[];
  steps: (TransferEntity & { documents: TransferDocument[] })[];
  documents: TransferDocument[];
};
export const judicialMetadataLabels = [
  "Tribunal", "Court", "Jurisdição", "Jurisdiction", "Grau", "Instância",
  "Instância / grau", "Court instance", "Código da classe", "Classe código", "Class code",
  "Classe", "Descrição da classe", "Class", "Class description", "Abreviação da classe",
  "Classe abreviada", "Class abbreviation", "Órgão julgador", "Órgão judicial",
  "Judicial body", "Court body", "Autuação", "Data de autuação", "Autuation date",
  "Ajuizamento", "Data de ajuizamento", "Filing date", "Distribuição", "Distribuição original",
  "Data da distribuição", "Data de distribuição", "Distribuído em", "Original distribution",
  "Última distribuição", "Data da última distribuição", "Last distribution",
  "Data do último movimento", "Última movimentação", "Last movement date",
  "Texto do último movimento", "Último movimento", "Last movement",
  "Assuntos", "Assunto", "Subjects", "Subject", "Relator", "Órgão colegiado", "Processo referência",
] as const;

export function transferJudicialMetadata(value: Prisma.JsonValue): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(
    (entry): entry is [string, string] => judicialMetadataLabels.includes(entry[0] as typeof judicialMetadataLabels[number]) &&
      typeof entry[1] === "string",
  ));
}
export type ProcessTransferBundle = {
  version: 1;
  sourceCompanyId: string;
  selectedResponsibleId: string;
  records: TransferRecord[];
};

const include = {
  assignees: true, interestedClients: true,
  parties: { include: { internalLawyerRepresentations: true, externalLawyerRepresentations: true } },
  externalLawyers: true, subjects: true, priorities: true, hearings: true,
  steps: { include: { documents: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
  processDocuments: true,
  _count: { select: { mniOperations: true, mniIntimations: true } },
} satisfies Prisma.ProcessInclude;

export function transferDigest(value: unknown): string {
  function stable(v: unknown): unknown {
    if (Array.isArray(v)) return v.map(stable);
    if (v && typeof v === "object") return Object.fromEntries(
      Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, stable(x)]),
    );
    return v;
  }
  return createHash("sha256").update(JSON.stringify(stable(value))).digest("hex");
}

export function transferData(value: object, keys: readonly string[]): TransferData {
  const source = value as Record<string, unknown>;
  return Object.fromEntries(keys.map(key => {
    const v = source[key];
    if (v === undefined) throw new Error(`Campo ausente no pacote: ${key}`);
    if (v instanceof Date) return [key, v.toISOString()];
    if (Prisma.Decimal.isDecimal(v)) return [key, v.toFixed(2)];
    if (v !== null && !["string", "number", "boolean"].includes(typeof v)) {
      throw new Error(`Campo não escalar no pacote: ${key}`);
    }
    return [key, v as TransferValue];
  }));
}

export const partyFields = ["pole", "name", "proceduralRole", "originalIdentification", "document", "address", "email", "sortOrder"] as const;
export const lawyerFields = ["name", "oabNumber", "oabState", "document", "email"] as const;
export const stepFields = ["title", "description", "occurredAt", "sortOrder", "source", "externalCode", "externalId", "externalHash", "createdAt"] as const;
export const documentFields = ["name", "mimeType", "size", "createdAt"] as const;

/** Called with a server-authenticated actor; does not read production or write either database. */
export async function exportProcessTransferBundle(
  tx: Prisma.TransactionClient,
  input: { actorId: string; companyId: string; responsibleId: string; processIds: string[] },
): Promise<ProcessTransferBundle> {
  const actor = await tx.user.findUnique({ where: { id: input.actorId } });
  if (!actor || !["ADMIN", "MANAGER"].includes(actor.role) ||
    (actor.role !== "ADMIN" && actor.companyId !== input.companyId)) {
    throw new Error("Sem autorização para preparar a transferência deste escritório.");
  }
  const responsible = await tx.user.findUnique({ where: { id: input.responsibleId } });
  if (!responsible || responsible.companyId !== input.companyId ||
    !["USER", "MANAGER"].includes(responsible.role)) throw new Error("Responsável de origem inválido.");
  if (!input.processIds.length || new Set(input.processIds).size !== input.processIds.length) {
    throw new Error("Seleção de origem vazia ou repetida.");
  }
  const processes = await tx.process.findMany({
    where: { id: { in: input.processIds }, companyId: input.companyId, assignees: { some: { userId: input.responsibleId } } },
    include, orderBy: { id: "asc" },
  });
  if (processes.length !== input.processIds.length) throw new Error("Processo fora do escopo autorizado.");
  function entity(row: { id: string }, keys: readonly string[]): TransferEntity {
    return { sourceId: row.id, data: transferData(row, keys) };
  }
  function document(row: Pick<Prisma.ProcessDocumentGetPayload<object>,
    "id" | "objectKey" | "fileUrl" | "uploadedById" | "name" | "mimeType" | "size" | "createdAt"
  >): TransferDocument {
    return { ...entity(row, documentFields), objectKey: row.objectKey, fileUrl: row.fileUrl, uploadedById: row.uploadedById };
  }
  return {
    version: 1, sourceCompanyId: input.companyId, selectedResponsibleId: input.responsibleId,
    records: processes.map(p => {
      if (p._count.mniOperations || p._count.mniIntimations) {
        throw new Error("O processo possui integrações MNI: preparar preservação específica antes de transferir.");
      }
      if (p.groupId) throw new Error("Agrupamento de origem exige plano explícito antes da transferência.");
      return {
        sourceId: p.id, companyId: p.companyId, data: transferData(p, transferProcessFields),
        legacyJudicialMetadata: transferJudicialMetadata(p.providerMetadata),
        assigneeIds: p.assignees.map(a => a.userId).sort(),
        clientId: p.clientId, interestedClientIds: p.interestedClients.map(c => c.userId).sort(),
        parties: p.parties.map(party => ({
          ...entity(party, partyFields),
          internalUserIds: party.internalLawyerRepresentations.map(r => r.userId).sort(),
          externalLawyerIds: party.externalLawyerRepresentations.map(r => r.externalLawyerId).sort(),
        })),
        externalLawyers: p.externalLawyers.map(row => entity(row, lawyerFields)),
        subjects: p.subjects.map(row => entity(row, ["code", "description", "sortOrder"])),
        priorities: p.priorities.map(row => entity(row, ["code", "label", "sortOrder"])),
        hearings: p.hearings.map(row => entity(row, ["startsAt", "description", "originalText"])),
        steps: p.steps.map(row => ({
          ...entity(row, stepFields),
          // Visibility is deliberately NOT copied to a destination portal.
          documents: row.documents.map(document),
        })),
        documents: p.processDocuments.map(document),
      };
    }),
  };
}

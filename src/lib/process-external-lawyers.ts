import { z } from "zod";
import type { Prisma } from "@prisma/client";

export type ExternalLawyerData = {
  name: string;
  oabNumber: string | null;
  oabState: string | null;
  document: string | null;
  email: string | null;
};

const externalLawyerSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do advogado externo.").max(300),
  oabNumber: z.string().trim().max(40).optional().default(""),
  oabState: z.string().trim().max(2).optional().default("").transform((value) => value.toUpperCase()),
  document: z.string().trim().max(80).optional().default(""),
  email: z.string().trim().max(320).optional().default(""),
}).superRefine((data, ctx) => {
  if (data.oabState && !/^[A-Z]{2}$/.test(data.oabState)) {
    ctx.addIssue({ code: "custom", path: ["oabState"], message: "UF da OAB inválida." });
  }
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    ctx.addIssue({ code: "custom", path: ["email"], message: "E-mail inválido." });
  }
});

export function parseExternalLawyerInput(
  formData: FormData,
  existing?: ExternalLawyerData,
): ExternalLawyerData {
  const value = (key: keyof ExternalLawyerData) => {
    if (formData.has(key)) return String(formData.get(key) ?? "");
    return existing?.[key] ?? "";
  };
  const parsed = externalLawyerSchema.safeParse({
    name: value("name"),
    oabNumber: value("oabNumber"),
    oabState: value("oabState"),
    document: value("document"),
    email: value("email"),
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Dados do advogado externo inválidos.");
  }
  return {
    name: parsed.data.name,
    oabNumber: parsed.data.oabNumber || null,
    oabState: parsed.data.oabState || null,
    document: parsed.data.document || null,
    email: parsed.data.email || null,
  };
}

export function parseExternalLawyerPartyIds(formData: FormData): string[] | undefined {
  const key = "partyIdsJson";
  if (!formData.has(key)) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(formData.get(key) ?? ""));
  } catch {
    throw new Error("Formato inválido para as partes representadas.");
  }
  if (!Array.isArray(parsed) || parsed.length > 300 || parsed.some(
    (id) => typeof id !== "string" || !id.trim() || id.length > 100,
  )) {
    throw new Error("Lista de partes representadas inválida.");
  }
  const ids = parsed.map((id: string) => id.trim());
  if (new Set(ids).size !== ids.length) {
    throw new Error("Uma parte foi selecionada mais de uma vez.");
  }
  return ids;
}

export function assertExternalLawyerManagementAccess(
  role: string,
  sessionCompanyId: string | null,
  processCompanyId: string,
): void {
  if (role !== "ADMIN" && role !== "MANAGER") {
    throw new Error("Somente administradores e gestores podem gerenciar advogados externos.");
  }
  if (role !== "ADMIN" && sessionCompanyId !== processCompanyId) {
    throw new Error("Sem permissão para este escritório.");
  }
}

export async function createExternalLawyerWithRepresentations(
  tx: Prisma.TransactionClient,
  processId: string,
  data: ExternalLawyerData,
  partyIds: string[],
) {
  const lawyer = await tx.processExternalLawyer.create({ data: { processId, ...data } });
  await reconcileExternalRepresentations(tx, processId, lawyer.id, partyIds);
  return lawyer;
}

export async function updateExternalLawyerWithRepresentations(
  tx: Prisma.TransactionClient,
  processId: string,
  externalLawyerId: string,
  data: ExternalLawyerData,
  partyIds?: string[],
) {
  const result = await tx.processExternalLawyer.updateMany({
    where: { id: externalLawyerId, processId },
    data,
  });
  if (result.count !== 1) throw new Error("Advogado externo não pertence a este processo.");
  if (partyIds !== undefined) {
    await reconcileExternalRepresentations(tx, processId, externalLawyerId, partyIds);
  }
  return tx.processExternalLawyer.findFirstOrThrow({
    where: { id: externalLawyerId, processId },
  });
}

export async function deleteExternalLawyerWithRepresentations(
  tx: Prisma.TransactionClient,
  processId: string,
  externalLawyerId: string,
): Promise<void> {
  const result = await tx.processExternalLawyer.deleteMany({
    where: { id: externalLawyerId, processId },
  });
  if (result.count !== 1) throw new Error("Advogado externo não pertence a este processo.");
}

async function reconcileExternalRepresentations(
  tx: Prisma.TransactionClient,
  processId: string,
  externalLawyerId: string,
  partyIds: string[],
): Promise<void> {
  if (partyIds.length > 0) {
    const validParties = await tx.processParty.findMany({
      where: { processId, id: { in: partyIds } },
      select: { id: true },
    });
    if (validParties.length !== partyIds.length) {
      throw new Error("Uma ou mais partes não pertencem a este processo.");
    }
  }

  const current = await tx.processPartyExternalLawyer.findMany({
    where: { processId, externalLawyerId },
    select: { partyId: true },
  });
  const currentIds = new Set(current.map(({ partyId }) => partyId));
  const selectedIds = new Set(partyIds);
  const remove = [...currentIds].filter((partyId) => !selectedIds.has(partyId));
  const add = partyIds.filter((partyId) => !currentIds.has(partyId));

  if (remove.length > 0) {
    await tx.processPartyExternalLawyer.deleteMany({
      where: { processId, externalLawyerId, partyId: { in: remove } },
    });
  }
  if (add.length > 0) {
    await tx.processPartyExternalLawyer.createMany({
      data: add.map((partyId) => ({ processId, externalLawyerId, partyId })),
    });
  }
}

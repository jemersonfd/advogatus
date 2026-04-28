"use server";

import { prisma } from "@/lib/prisma";
import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ROLES } from "@/lib/roles";

const installmentSchema = z.object({
  sequence: z.number().int().min(1),
  dueDate: z.string().min(1),
  amount: z.number().min(0),
});

const baseSchema = z.object({
  name: z.string().min(1),
  startDate: z.string().min(1),
  totalValue: z.number().min(0),
  downPayment: z.number().min(0),
  installmentsCount: z.number().int().min(0),
  documentId: z
    .string()
    .optional()
    .or(z.literal(""))
    .transform((v) => (v === "" ? undefined : v)),
  contractIds: z.array(z.string().min(1)),
  installments: z.array(installmentSchema),
});

const createSchema = baseSchema.extend({
  clientId: z.string().min(1),
  companyId: z.string().min(1),
});

async function checkManagerPermission(
  session: { user: { role: string; companyId?: string | null } },
  companyId: string,
) {
  if (session.user.role === ROLES.MANAGER && session.user.companyId !== companyId) {
    throw new Error("Você não tem permissão para gerenciar acordos deste escritório");
  }
}

async function resolveClient(clientId: string, companyId: string) {
  const client = await prisma.user.findUnique({
    where: { id: clientId, role: ROLES.CLIENT },
    select: { id: true, companyId: true },
  });
  if (!client) throw new Error("Cliente não encontrado");
  if (client.companyId !== companyId) {
    throw new Error("O cliente informado não pertence ao escritório selecionado");
  }
}

async function validateDocumentScope(documentId: string | undefined, clientId: string) {
  if (!documentId) return;
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    select: { clientId: true },
  });
  if (!doc) throw new Error("Documento não encontrado");
  if (doc.clientId !== clientId) {
    throw new Error("O documento informado não pertence a este cliente");
  }
}

async function validateContractsScope(contractIds: string[], clientId: string, companyId: string) {
  if (contractIds.length === 0) return;
  const ids = Array.from(new Set(contractIds));
  const found = await prisma.contract.findMany({
    where: { id: { in: ids } },
    select: { id: true, clientId: true, companyId: true },
  });
  if (found.length !== ids.length) {
    throw new Error("Um ou mais contratos não foram encontrados");
  }
  for (const c of found) {
    if (c.clientId !== clientId) {
      throw new Error("Algum contrato selecionado não pertence a este cliente");
    }
    if (c.companyId !== companyId) {
      throw new Error("Algum contrato selecionado não pertence ao escritório do acordo");
    }
  }
}

function validateInstallmentConsistency(
  installmentsCount: number,
  installments: { sequence: number; dueDate: string; amount: number }[],
) {
  if (installmentsCount > 0 && installments.length !== installmentsCount) {
    throw new Error(
      `O acordo tem ${installmentsCount} parcela(s) mas foram informadas ${installments.length}. Gere as parcelas antes de salvar.`,
    );
  }
  if (installmentsCount === 0 && installments.length > 0) {
    throw new Error("Parcelas informadas para acordo sem parcelamento.");
  }
  for (const inst of installments) {
    if (!inst.dueDate)
      throw new Error(`Parcela ${inst.sequence}: data de vencimento obrigatória.`);
    if (inst.amount < 0)
      throw new Error(`Parcela ${inst.sequence}: valor não pode ser negativo.`);
  }
}

export async function createAgreement(data: {
  clientId: string;
  companyId: string;
  name: string;
  startDate: string;
  totalValue: number;
  downPayment: number;
  installmentsCount: number;
  documentId?: string;
  contractIds: string[];
  installments: { sequence: number; dueDate: string; amount: number }[];
}) {
  const session = await requireManagerOrAdmin();
  const parsed = createSchema.safeParse(data);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");

  const {
    clientId,
    companyId,
    name,
    startDate,
    totalValue,
    downPayment,
    installmentsCount,
    documentId,
    contractIds,
    installments,
  } = parsed.data;

  await checkManagerPermission(session, companyId);
  await resolveClient(clientId, companyId);
  await validateDocumentScope(documentId, clientId);
  await validateContractsScope(contractIds, clientId, companyId);
  validateInstallmentConsistency(installmentsCount, installments);

  await prisma.financialAgreement.create({
    data: {
      clientId,
      companyId,
      name,
      startDate: new Date(startDate),
      totalValue,
      downPayment,
      installmentsCount,
      documentId: documentId ?? null,
      installments: {
        create: installments.map((inst) => ({
          sequence: inst.sequence,
          dueDate: new Date(inst.dueDate),
          amount: inst.amount,
        })),
      },
      contracts: {
        create: Array.from(new Set(contractIds)).map((id) => ({ contractId: id })),
      },
    },
  });

  revalidatePath(`/dashboard/clientes/${clientId}`, "page");
}

export async function updateAgreement(
  agreementId: string,
  data: {
    name: string;
    startDate: string;
    totalValue: number;
    downPayment: number;
    installmentsCount: number;
    documentId?: string;
    contractIds: string[];
    installments: { sequence: number; dueDate: string; amount: number }[];
  },
) {
  const session = await requireManagerOrAdmin();

  const existing = await prisma.financialAgreement.findUnique({ where: { id: agreementId } });
  if (!existing) throw new Error("Acordo não encontrado");

  await checkManagerPermission(session, existing.companyId);

  const parsed = baseSchema.safeParse(data);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");

  const {
    name,
    startDate,
    totalValue,
    downPayment,
    installmentsCount,
    documentId,
    contractIds,
    installments,
  } = parsed.data;

  await validateDocumentScope(documentId, existing.clientId);
  await validateContractsScope(contractIds, existing.clientId, existing.companyId);
  validateInstallmentConsistency(installmentsCount, installments);

  await prisma.$transaction([
    prisma.agreementInstallment.deleteMany({ where: { agreementId } }),
    prisma.contractAgreement.deleteMany({ where: { agreementId } }),
    prisma.financialAgreement.update({
      where: { id: agreementId },
      data: {
        name,
        startDate: new Date(startDate),
        totalValue,
        downPayment,
        installmentsCount,
        documentId: documentId ?? null,
        installments: {
          create: installments.map((inst) => ({
            sequence: inst.sequence,
            dueDate: new Date(inst.dueDate),
            amount: inst.amount,
          })),
        },
        contracts: {
          create: Array.from(new Set(contractIds)).map((id) => ({ contractId: id })),
        },
      },
    }),
  ]);

  revalidatePath(`/dashboard/clientes/${existing.clientId}`, "page");
}

export async function deleteAgreement(agreementId: string) {
  const session = await requireManagerOrAdmin();

  const existing = await prisma.financialAgreement.findUnique({ where: { id: agreementId } });
  if (!existing) throw new Error("Acordo não encontrado");

  await checkManagerPermission(session, existing.companyId);

  await prisma.financialAgreement.delete({ where: { id: agreementId } });
  revalidatePath(`/dashboard/clientes/${existing.clientId}`, "page");
}

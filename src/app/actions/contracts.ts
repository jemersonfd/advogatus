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

const contractSchema = z.object({
  clientId: z.string().min(1),
  companyId: z.string().min(1),
  name: z.string().min(1),
  startDate: z.string().min(1),
  totalValue: z.number().min(0),
  downPayment: z.number().min(0),
  installmentsCount: z.number().int().min(0),
  documentId: z.string().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
  installments: z.array(installmentSchema),
});

async function resolveClient(clientId: string, companyId: string) {
  const client = await prisma.user.findUnique({
    where: { id: clientId, role: ROLES.CLIENT },
    select: { id: true, companyId: true },
  });
  if (!client) throw new Error("Cliente não encontrado");
  if (client.companyId !== companyId) {
    throw new Error("O cliente informado não pertence ao escritório selecionado");
  }
  return client;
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

function validateInstallmentConsistency(
  installmentsCount: number,
  installments: { sequence: number; dueDate: string; amount: number }[]
) {
  if (installmentsCount > 0 && installments.length !== installmentsCount) {
    throw new Error(
      `O contrato tem ${installmentsCount} parcela(s) mas foram informadas ${installments.length}. Gere as parcelas antes de salvar.`
    );
  }
  if (installmentsCount === 0 && installments.length > 0) {
    throw new Error("Parcelas informadas para contrato sem parcelamento.");
  }
  for (const inst of installments) {
    if (!inst.dueDate) throw new Error(`Parcela ${inst.sequence}: data de vencimento obrigatória.`);
    if (inst.amount < 0) throw new Error(`Parcela ${inst.sequence}: valor não pode ser negativo.`);
  }
}

async function checkManagerPermission(
  session: { user: { role: string; companyId?: string | null } },
  companyId: string
) {
  if (session.user.role === ROLES.MANAGER && session.user.companyId !== companyId) {
    throw new Error("Você não tem permissão para gerenciar contratos deste escritório");
  }
}

export async function createContract(data: {
  clientId: string;
  companyId: string;
  name: string;
  startDate: string;
  totalValue: number;
  downPayment: number;
  installmentsCount: number;
  documentId?: string;
  installments: { sequence: number; dueDate: string; amount: number }[];
}) {
  const session = await requireManagerOrAdmin();
  const parsed = contractSchema.safeParse(data);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");

  const { clientId, companyId, name, startDate, totalValue, downPayment, installmentsCount, documentId, installments } = parsed.data;

  await checkManagerPermission(session, companyId);
  await resolveClient(clientId, companyId);
  await validateDocumentScope(documentId, clientId);
  validateInstallmentConsistency(installmentsCount, installments);

  await prisma.contract.create({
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
    },
  });

  revalidatePath(`/dashboard/clientes/${clientId}`, "layout");
}

export async function updateContract(
  contractId: string,
  data: {
    name: string;
    startDate: string;
    totalValue: number;
    downPayment: number;
    installmentsCount: number;
    documentId?: string;
    installments: { sequence: number; dueDate: string; amount: number }[];
  }
) {
  const session = await requireManagerOrAdmin();

  const existing = await prisma.contract.findUnique({ where: { id: contractId } });
  if (!existing) throw new Error("Contrato não encontrado");

  await checkManagerPermission(session, existing.companyId);

  const parsed = z.object({
    name: z.string().min(1),
    startDate: z.string().min(1),
    totalValue: z.number().min(0),
    downPayment: z.number().min(0),
    installmentsCount: z.number().int().min(0),
    documentId: z.string().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
    installments: z.array(installmentSchema),
  }).safeParse(data);

  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");

  const { name, startDate, totalValue, downPayment, installmentsCount, documentId, installments } = parsed.data;

  await validateDocumentScope(documentId, existing.clientId);
  validateInstallmentConsistency(installmentsCount, installments);

  await prisma.$transaction([
    prisma.contractInstallment.deleteMany({ where: { contractId } }),
    prisma.contract.update({
      where: { id: contractId },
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
      },
    }),
  ]);

  revalidatePath(`/dashboard/clientes/${existing.clientId}`, "layout");
}

export async function deleteContract(contractId: string) {
  const session = await requireManagerOrAdmin();

  const existing = await prisma.contract.findUnique({ where: { id: contractId } });
  if (!existing) throw new Error("Contrato não encontrado");

  await checkManagerPermission(session, existing.companyId);

  await prisma.contract.delete({ where: { id: contractId } });
  revalidatePath(`/dashboard/clientes/${existing.clientId}`, "layout");
}

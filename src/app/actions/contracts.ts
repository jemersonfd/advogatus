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

async function checkPermission(session: { user: { role: string; companyId?: string | null } }, companyId: string) {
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
  await checkPermission(session, companyId);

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

  revalidatePath(`/dashboard/clientes/${clientId}`);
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

  await checkPermission(session, existing.companyId);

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

  revalidatePath(`/dashboard/clientes/${existing.clientId}`);
}

export async function deleteContract(contractId: string) {
  const session = await requireManagerOrAdmin();

  const existing = await prisma.contract.findUnique({ where: { id: contractId } });
  if (!existing) throw new Error("Contrato não encontrado");

  await checkPermission(session, existing.companyId);

  await prisma.contract.delete({ where: { id: contractId } });
  revalidatePath(`/dashboard/clientes/${existing.clientId}`);
}

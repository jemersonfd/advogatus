"use server";

import { prisma } from "@/lib/prisma";
import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ROLES } from "@/lib/roles";

const contractSchema = z.object({
  clientId: z.string().min(1),
  companyId: z.string().min(1),
  name: z.string().min(1),
  startDate: z.string().min(1),
  documentId: z
    .string()
    .optional()
    .or(z.literal(""))
    .transform((v) => (v === "" ? undefined : v)),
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

async function checkManagerPermission(
  session: { user: { role: string; companyId?: string | null } },
  companyId: string,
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
  documentId?: string;
}) {
  const session = await requireManagerOrAdmin();
  const parsed = contractSchema.safeParse(data);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");

  const { clientId, companyId, name, startDate, documentId } = parsed.data;

  await checkManagerPermission(session, companyId);
  await resolveClient(clientId, companyId);
  await validateDocumentScope(documentId, clientId);

  await prisma.contract.create({
    data: {
      clientId,
      companyId,
      name,
      startDate: new Date(startDate),
      documentId: documentId ?? null,
    },
  });

  revalidatePath(`/dashboard/clientes/${clientId}`, "page");
}

export async function updateContract(
  contractId: string,
  data: {
    name: string;
    startDate: string;
    documentId?: string;
  },
) {
  const session = await requireManagerOrAdmin();

  const existing = await prisma.contract.findUnique({ where: { id: contractId } });
  if (!existing) throw new Error("Contrato não encontrado");

  await checkManagerPermission(session, existing.companyId);

  const parsed = z
    .object({
      name: z.string().min(1),
      startDate: z.string().min(1),
      documentId: z
        .string()
        .optional()
        .or(z.literal(""))
        .transform((v) => (v === "" ? undefined : v)),
    })
    .safeParse(data);

  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");

  const { name, startDate, documentId } = parsed.data;

  await validateDocumentScope(documentId, existing.clientId);

  await prisma.contract.update({
    where: { id: contractId },
    data: {
      name,
      startDate: new Date(startDate),
      documentId: documentId ?? null,
    },
  });

  revalidatePath(`/dashboard/clientes/${existing.clientId}`, "page");
}

export async function deleteContract(contractId: string) {
  const session = await requireManagerOrAdmin();

  const existing = await prisma.contract.findUnique({ where: { id: contractId } });
  if (!existing) throw new Error("Contrato não encontrado");

  await checkManagerPermission(session, existing.companyId);

  await prisma.contract.delete({ where: { id: contractId } });
  revalidatePath(`/dashboard/clientes/${existing.clientId}`, "page");
}

"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireManagerAdminOrUser } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { commitProcessClientMergeInTransaction, searchProcessClientMergeInTransaction } from "@/lib/process-client-merge";
import { runProcessMergeBatchInTransaction, type ProcessMergeBatchInput } from "@/lib/process-automatic-merge";

const id = z.string().min(1).max(200);
const company = z.object({ companyId: id.optional() });

export async function runProcessMergeBatch(input: ProcessMergeBatchInput = {}) {
  const session = await requireManagerAdminOrUser();
  const parsed = company.extend({ afterId: id.optional() }).parse(input);
  const result = await prisma.$transaction(
    tx => runProcessMergeBatchInTransaction(tx, session.user.id, parsed), { timeout: 30000 },
  );
  revalidatePath("/dashboard/processos", "layout");
  revalidatePath("/dashboard/clientes", "layout");
  return result;
}

export async function searchProcessClientMerge(input: { companyId?: string; page?: number } = {}) {
  const session = await requireManagerAdminOrUser();
  const parsed = company.extend({ page: z.number().int().min(1).max(100000).optional() }).parse(input);
  return prisma.$transaction(tx => searchProcessClientMergeInTransaction(tx, session.user.id, parsed), { timeout: 15000 });
}

export async function commitProcessClientMerge(input: {
  companyId?: string; matches: { processId: string; clientId: string; expectedDocument: string }[];
}) {
  const session = await requireManagerAdminOrUser();
  const parsed = company.extend({
    matches: z.array(z.object({ processId: id, clientId: id, expectedDocument: z.string().regex(/^(?:\d{11}|\d{14})$/) })).min(1).max(50),
  }).parse(input);
  const result = await prisma.$transaction(tx => commitProcessClientMergeInTransaction(tx, session.user.id, parsed), { timeout: 30000 });
  revalidatePath("/dashboard/processos", "layout");
  revalidatePath("/dashboard/clientes", "layout");
  return result;
}

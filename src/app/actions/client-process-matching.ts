"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireManagerAdminOrUser } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { linkClientProcessMatchesInTransaction, searchClientProcessMatchesInTransaction } from "@/lib/client-process-matching";

export async function searchClientProcessMatches(clientId: string, page = 1) {
  const session = await requireManagerAdminOrUser();
  z.string().min(1).max(200).parse(clientId);
  z.number().int().positive().finite().parse(page);
  return prisma.$transaction(tx => searchClientProcessMatchesInTransaction(tx, session.user.id, clientId, page));
}

export async function linkClientProcessMatches(input: { clientId: string; processIds: string[]; expectedDocument: string }) {
  const session = await requireManagerAdminOrUser();
  const parsed = z.object({
    clientId: z.string().min(1).max(200),
    processIds: z.array(z.string().min(1).max(200)).min(1).max(100),
    expectedDocument: z.string().regex(/^(?:\d{11}|\d{14})$/),
  }).parse(input);
  const result = await prisma.$transaction(tx => linkClientProcessMatchesInTransaction(tx, session.user.id, parsed), { timeout: 15000 });
  revalidatePath("/dashboard/clientes");
  revalidatePath(`/dashboard/clientes/${parsed.clientId}`);
  revalidatePath(`/dashboard/clientes/${parsed.clientId}/processos`);
  revalidatePath("/dashboard/processos", "layout");
  return result;
}

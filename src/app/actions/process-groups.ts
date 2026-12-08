"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireManagerAdminOrUser } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { detachProcessGroupInTransaction, findProcessGroupCandidates, readProcessGrouping, saveProcessGroupInTransaction } from "@/lib/process-groups";
import type { SaveProcessGroupInput } from "@/lib/process-group-types";

const id = z.string().min(1).max(200);
export async function getProcessGrouping(processId: string) {
  const session = await requireManagerAdminOrUser();
  return prisma.$transaction(tx => readProcessGrouping(tx, session.user.id, id.parse(processId)));
}
export async function searchProcessGroupCandidates(processId: string, query = "") {
  const session = await requireManagerAdminOrUser();
  return prisma.$transaction(tx => findProcessGroupCandidates(tx, session.user.id, id.parse(processId), z.string().max(200).parse(query)));
}
function refresh() {
  revalidatePath("/dashboard/processos", "layout");
  revalidatePath("/dashboard/clientes", "layout");
}
export async function saveProcessGrouping(input: SaveProcessGroupInput) {
  const session = await requireManagerAdminOrUser();
  const data = z.object({
    anchorProcessId: id, expectedGroupId: id.nullable(), expectedRevision: z.string().datetime().nullable(),
    title: z.string().trim().min(1).max(300),
    members: z.array(z.object({ processId: id, label: z.string().trim().max(100), kind: z.enum(["TRAMITATION", "OVERLAP"]) })).min(2).max(50),
  }).parse(input);
  const result = await prisma.$transaction(tx => saveProcessGroupInTransaction(tx, session.user.id, data), { timeout: 15000 });
  refresh();
  return result;
}
export async function detachProcessGrouping(input: { processId: string; expectedGroupId: string; expectedRevision: string }) {
  const session = await requireManagerAdminOrUser();
  const data = z.object({ processId: id, expectedGroupId: id, expectedRevision: z.string().datetime() }).parse(input);
  const result = await prisma.$transaction(tx => detachProcessGroupInTransaction(tx, session.user.id, data), { timeout: 15000 });
  refresh();
  return result;
}

"use server";

import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { revalidatePath } from "next/cache";
async function requireSharePermission(companyId: string) {
  const session = await requireSession();
  const { role, companyId: userCompanyId } = session.user;
  if (role !== ROLES.ADMIN && role !== ROLES.MANAGER) {
    throw new Error("Sem permissão para gerenciar link de compartilhamento");
  }
  if (role === ROLES.MANAGER && userCompanyId !== companyId) {
    throw new Error("Sem permissão para este escritório");
  }
}

export async function generateKanbanShareToken(companyId: string): Promise<string> {
  await requireSharePermission(companyId);
  const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  await prisma.company.update({
    where: { id: companyId },
    data: { shareToken: token },
  });
  revalidatePath("/dashboard/tarefas");
  return token;
}

export async function revokeKanbanShareToken(companyId: string): Promise<void> {
  await requireSharePermission(companyId);
  await prisma.company.update({
    where: { id: companyId },
    data: { shareToken: null },
  });
  revalidatePath("/dashboard/tarefas");
}

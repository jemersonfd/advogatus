"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";

type SessionUser = { id: string; role: string; companyId?: string | null };

const ALL_STATUSES = ["PLANNED", "READY", "IN_PROGRESS", "IN_REVIEW", "DONE"] as const;
type KanbanStatus = (typeof ALL_STATUSES)[number];

export type ColumnSetting = {
  status: KanbanStatus;
  label: string;
  hidden: boolean;
};

async function getAuthorizedUser(): Promise<SessionUser> {
  const session = await auth();
  if (!session?.user) throw new Error("Não autenticado.");
  return session.user as SessionUser;
}

export async function saveKanbanColumnsAction(
  companyId: string,
  columns: ColumnSetting[]
): Promise<{ error?: string }> {
  const user = await getAuthorizedUser();

  if (user.role === ROLES.CLIENT || user.role === ROLES.USER) {
    return { error: "Sem permissão." };
  }

  const targetCompanyId =
    user.role === ROLES.ADMIN ? companyId : user.companyId;
  if (!targetCompanyId) return { error: "Empresa não informada." };

  if (user.role === ROLES.MANAGER && targetCompanyId !== user.companyId) {
    return { error: "Sem permissão." };
  }

  const visibleCount = columns.filter((c) => !c.hidden).length;
  if (visibleCount < 2) {
    return { error: "É necessário manter pelo menos 2 colunas visíveis." };
  }

  const invalidStatus = columns.find((c) => !ALL_STATUSES.includes(c.status));
  if (invalidStatus) return { error: "Status de coluna inválido." };

  if (columns.length !== ALL_STATUSES.length) {
    return { error: "É necessário enviar configuração para todas as colunas." };
  }

  await prisma.$transaction(
    columns.map((col) => {
      const label = col.label.trim().slice(0, 60) || col.status;
      return prisma.kanbanColumn.upsert({
        where: { companyId_status: { companyId: targetCompanyId, status: col.status } },
        update: { label, hidden: col.hidden },
        create: { companyId: targetCompanyId, status: col.status, label, hidden: col.hidden },
      });
    })
  );

  revalidatePath("/dashboard/tarefas");
  return {};
}

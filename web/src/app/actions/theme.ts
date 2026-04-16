"use server";

import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { isValidColor } from "@/lib/theme";
import { revalidatePath } from "next/cache";

export async function saveCompanyTheme(
  companyId: string,
  primaryColor: string | null,
): Promise<{ success: boolean; error?: string }> {
  const session = await requireSession();
  const { role, companyId: userCompanyId } = session.user;

  if (role === ROLES.ADMIN) {
    const exists = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } });
    if (!exists) return { success: false, error: "Empresa não encontrada." };
  } else if (role === ROLES.MANAGER) {
    if (companyId !== userCompanyId) return { success: false, error: "Sem permissão." };
  } else {
    return { success: false, error: "Sem permissão." };
  }

  if (primaryColor !== null && !isValidColor(primaryColor)) {
    return { success: false, error: "Cor inválida. Use o formato #rrggbb." };
  }

  await prisma.company.update({
    where: { id: companyId },
    data: { primaryColor },
  });

  revalidatePath("/dashboard", "layout");
  return { success: true };
}

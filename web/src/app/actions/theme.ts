"use server";

import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { isValidColor } from "@/lib/theme";
import { revalidatePath } from "next/cache";

/** Verifica permissão e retorna true se OK, ou um objeto de erro */
async function checkPermission(companyId: string): Promise<{ success: false; error: string } | null> {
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
  return null;
}

export async function saveCompanyTheme(
  companyId: string,
  primaryColor: string | null,
): Promise<{ success: boolean; error?: string }> {
  const permErr = await checkPermission(companyId);
  if (permErr) return permErr;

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

export async function saveCompanyLogo(
  companyId: string,
  logoUrl: string | null,
): Promise<{ success: boolean; error?: string }> {
  const permErr = await checkPermission(companyId);
  if (permErr) return permErr;

  // Valida: null (remover), ou data URL de imagem, ou URL https
  if (logoUrl !== null) {
    const isDataUrl = logoUrl.startsWith("data:image/");
    const isHttpsUrl = logoUrl.startsWith("https://");
    if (!isDataUrl && !isHttpsUrl) {
      return { success: false, error: "Formato de logo inválido." };
    }
    // Limite de 10MB para data URLs (o next.config já permite 10mb no body)
    if (isDataUrl && logoUrl.length > 13_500_000) {
      return { success: false, error: "Logo muito grande. Máximo 10 MB." };
    }
  }

  await prisma.company.update({
    where: { id: companyId },
    data: { logoUrl },
  });

  revalidatePath("/dashboard", "layout");
  return { success: true };
}

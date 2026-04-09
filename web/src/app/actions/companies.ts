"use server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const companySchema = z.object({
  name: z.string().min(2),
  cnpj: z.string().regex(/^\d{14}$/, "CNPJ inválido"),
  state: z.string().min(2).max(2),
  city: z.string().min(2),
});

export async function createCompany(formData: FormData) {
  await requireAdmin();
  const parsed = companySchema.safeParse({
    name: formData.get("name"),
    cnpj: String(formData.get("cnpj") ?? "").replace(/\D/g, ""),
    state: String(formData.get("state") ?? "").toUpperCase(),
    city: formData.get("city"),
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  }
  await prisma.company.create({ data: parsed.data });
  revalidatePath("/dashboard/empresas");
}

export async function updateCompany(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Empresa inválida");
  const parsed = companySchema.safeParse({
    name: formData.get("name"),
    cnpj: String(formData.get("cnpj") ?? "").replace(/\D/g, ""),
    state: String(formData.get("state") ?? "").toUpperCase(),
    city: formData.get("city"),
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  }
  await prisma.company.update({ where: { id }, data: parsed.data });
  revalidatePath("/dashboard/empresas");
}

export async function deleteCompanyByForm(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Empresa inválida");
  await prisma.company.delete({ where: { id } });
  revalidatePath("/dashboard/empresas");
}

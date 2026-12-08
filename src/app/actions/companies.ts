"use server";

import { prisma } from "@/lib/prisma";
import { guardCompanyAssignedUserDeletion } from "@/lib/user-assignee-protection";
import { requireAdmin } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const RESERVED_SLUGS = new Set([
  "login", "cadastro", "dashboard", "api", "privacidade", "termos",
  "admin", "app", "www", "mail", "ftp", "favicon",
]);

function parseSlug(raw: unknown): string | null {
  const s = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!s) return null;
  return s;
}

function parseCustomDomain(raw: unknown): string | null {
  const s = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!s) return null;
  return s;
}

function validateSlug(slug: string): string {
  if (slug.length < 3) throw new Error("Slug deve ter ao menos 3 caracteres");
  if (slug.length > 50) throw new Error("Slug deve ter no máximo 50 caracteres");
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("Slug pode conter apenas letras minúsculas, números e hífens");
  if (RESERVED_SLUGS.has(slug)) throw new Error("Este slug é reservado e não pode ser usado");
  return slug;
}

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

  const slugRaw = parseSlug(formData.get("slug"));
  const slug = slugRaw ? validateSlug(slugRaw) : null;
  const customDomain = parseCustomDomain(formData.get("customDomain"));

  await prisma.company.create({ data: { ...parsed.data, slug, customDomain } });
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

  const slugRaw = parseSlug(formData.get("slug"));
  const slug = slugRaw ? validateSlug(slugRaw) : null;
  const customDomain = parseCustomDomain(formData.get("customDomain"));

  await prisma.company.update({ where: { id }, data: { ...parsed.data, slug, customDomain } });
  revalidatePath("/dashboard/empresas");
}

export async function deleteCompanyByForm(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Empresa inválida");
  await prisma.$transaction(async (tx) => {
    await guardCompanyAssignedUserDeletion(tx, id);
    await tx.company.delete({ where: { id } });
  });
  revalidatePath("/dashboard/empresas");
}

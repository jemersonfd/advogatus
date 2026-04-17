"use server";

import { prisma } from "@/lib/prisma";
import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ROLES } from "@/lib/roles";

const contactSchema = z.object({
  name: z.string().min(2, "Nome obrigatório"),
  phone: z.string().min(1, "Telefone obrigatório"),
  relationship: z.string().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
  role: z.string().min(1, "Função obrigatória"),
  companyId: z.string().min(1, "Escritório obrigatório"),
});

export async function createContact(formData: FormData) {
  const session = await requireManagerOrAdmin();

  const parsed = contactSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone"),
    relationship: formData.get("relationship") || "",
    role: formData.get("role"),
    companyId: formData.get("companyId"),
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");

  const { name, phone, relationship, role, companyId } = parsed.data;

  if (session.user.role === ROLES.MANAGER && session.user.companyId !== companyId) {
    throw new Error("Você só pode criar contatos do seu escritório");
  }

  await prisma.contact.create({
    data: { name, phone, relationship: relationship ?? null, role, companyId },
  });
  revalidatePath("/dashboard/contatos");
}

const contactUpdateSchema = contactSchema.extend({
  id: z.string().min(1),
});

export async function updateContact(formData: FormData) {
  const session = await requireManagerOrAdmin();

  const parsed = contactUpdateSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
    phone: formData.get("phone"),
    relationship: formData.get("relationship") || "",
    role: formData.get("role"),
    companyId: formData.get("companyId"),
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");

  const { id, name, phone, relationship, role, companyId } = parsed.data;

  const target = await prisma.contact.findUnique({ where: { id } });
  if (!target) throw new Error("Contato não encontrado");

  if (session.user.role === ROLES.MANAGER && target.companyId !== session.user.companyId) {
    throw new Error("Você só pode editar contatos do seu escritório");
  }

  await prisma.contact.update({
    where: { id },
    data: { name, phone, relationship: relationship ?? null, role, companyId },
  });
  revalidatePath("/dashboard/contatos");
}

export async function deleteContact(formData: FormData) {
  const session = await requireManagerOrAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Contato inválido");

  const target = await prisma.contact.findUnique({ where: { id } });
  if (!target) throw new Error("Contato não encontrado");

  if (session.user.role === ROLES.MANAGER && target.companyId !== session.user.companyId) {
    throw new Error("Você só pode excluir contatos do seu escritório");
  }

  await prisma.contact.delete({ where: { id } });
  revalidatePath("/dashboard/contatos");
}

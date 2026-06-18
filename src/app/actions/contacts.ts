"use server";

import { prisma } from "@/lib/prisma";
import { requireManagerOrAdmin, requireClient } from "@/lib/auth-helpers";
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

const clientContactSchema = z.object({
  clientId: z.string().min(1, "Cliente obrigatório"),
  name: z.string().min(2, "Nome obrigatório"),
  phone: z.string().min(1, "Telefone obrigatório"),
  relationship: z.string().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
  role: z.string().min(1, "Função obrigatória"),
});

export async function createClientContact(formData: FormData) {
  const session = await requireManagerOrAdmin();

  const parsed = clientContactSchema.safeParse({
    clientId: formData.get("clientId"),
    name: formData.get("name"),
    phone: formData.get("phone"),
    relationship: formData.get("relationship") || "",
    role: formData.get("role"),
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");

  const { clientId, name, phone, relationship, role } = parsed.data;

  const clientUser = await prisma.user.findUnique({
    where: { id: clientId, role: ROLES.CLIENT },
    select: { companyId: true },
  });
  if (!clientUser) throw new Error("Cliente não encontrado");

  const companyId = clientUser.companyId;
  if (!companyId) throw new Error("Cliente sem empresa vinculada");

  if (session.user.role === ROLES.MANAGER && session.user.companyId !== companyId) {
    throw new Error("Acesso não permitido");
  }

  await prisma.contact.create({
    data: { name, phone, relationship: relationship ?? null, role, companyId, clientId },
  });
  revalidatePath(`/dashboard/clientes/${clientId}`, "page");
}

const contactUpdateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(2, "Nome obrigatório"),
  phone: z.string().min(1, "Telefone obrigatório"),
  relationship: z.string().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
  role: z.string().min(1, "Função obrigatória"),
});

export async function updateContact(formData: FormData) {
  const session = await requireManagerOrAdmin();

  const parsed = contactUpdateSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
    phone: formData.get("phone"),
    relationship: formData.get("relationship") || "",
    role: formData.get("role"),
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");

  const { id, name, phone, relationship, role } = parsed.data;

  const target = await prisma.contact.findUnique({ where: { id } });
  if (!target) throw new Error("Contato não encontrado");

  if (session.user.role === ROLES.MANAGER && target.companyId !== session.user.companyId) {
    throw new Error("Você só pode editar contatos do seu escritório");
  }

  await prisma.contact.update({
    where: { id },
    data: { name, phone, relationship: relationship ?? null, role },
  });

  if (target.clientId) {
    revalidatePath(`/dashboard/clientes/${target.clientId}`, "page");
  } else {
    revalidatePath("/dashboard/contatos");
  }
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

  if (target.clientId) {
    revalidatePath(`/dashboard/clientes/${target.clientId}`, "page");
  } else {
    revalidatePath("/dashboard/contatos");
  }
}

/* ──────────────────────────────────────────────────────────────────────────
 * Client self-service: clientes gerenciam seus próprios contatos no portal.
 * clientId e companyId são SEMPRE derivados da sessão, nunca do formulário.
 * ──────────────────────────────────────────────────────────────────────── */

const clientSelfContactSchema = z.object({
  name: z.string().min(2, "Nome obrigatório"),
  phone: z.string().min(1, "Telefone obrigatório"),
  relationship: z.string().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
  role: z.string().min(1, "Função obrigatória"),
});

const clientSelfContactUpdateSchema = clientSelfContactSchema.extend({
  id: z.string().min(1),
});

export async function createClientContactSelf(formData: FormData) {
  const session = await requireClient();
  const clientId = session.user.id;
  const companyId = session.user.companyId;
  if (!companyId) throw new Error("Cliente sem empresa vinculada");

  const parsed = clientSelfContactSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone"),
    relationship: formData.get("relationship") || "",
    role: formData.get("role"),
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");

  const { name, phone, relationship, role } = parsed.data;

  await prisma.contact.create({
    data: { name, phone, relationship: relationship ?? null, role, companyId, clientId },
  });
  revalidatePath("/dashboard/cliente/contatos");
}

export async function updateClientContactSelf(formData: FormData) {
  const session = await requireClient();
  const clientId = session.user.id;
  const companyId = session.user.companyId;

  const parsed = clientSelfContactUpdateSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
    phone: formData.get("phone"),
    relationship: formData.get("relationship") || "",
    role: formData.get("role"),
  });
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");

  const { id, name, phone, relationship, role } = parsed.data;

  const target = await prisma.contact.findUnique({ where: { id } });
  if (!target || target.clientId !== clientId || target.companyId !== companyId) {
    throw new Error("Contato não encontrado");
  }

  await prisma.contact.update({
    where: { id },
    data: { name, phone, relationship: relationship ?? null, role },
  });
  revalidatePath("/dashboard/cliente/contatos");
}

export async function deleteClientContactSelf(formData: FormData) {
  const session = await requireClient();
  const clientId = session.user.id;
  const companyId = session.user.companyId;
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Contato inválido");

  const target = await prisma.contact.findUnique({ where: { id } });
  if (!target || target.clientId !== clientId || target.companyId !== companyId) {
    throw new Error("Contato não encontrado");
  }

  await prisma.contact.delete({ where: { id } });
  revalidatePath("/dashboard/cliente/contatos");
}

"use server";

import { prisma } from "@/lib/prisma";
import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { ROLES } from "@/lib/roles";

const clientCreateSchema = z.object({
  name: z.string().min(2),
  username: z
    .string()
    .min(3)
    .regex(/^[a-z0-9._-]+$/i, "Username inválido"),
  email: z.string().email().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
  password: z.string().min(6),
  companyId: z.string().min(1),
});

export async function createClient(formData: FormData) {
  const session = await requireManagerOrAdmin();
  const parsed = clientCreateSchema.safeParse({
    name: formData.get("name"),
    username: formData.get("username"),
    email: formData.get("email") || "",
    password: formData.get("password"),
    companyId: formData.get("companyId"),
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  }
  const { name, username, email, password, companyId } = parsed.data;
  const normalizedUsername = username.toLowerCase().trim();
  const normalizedEmail = email ? email.toLowerCase().trim() : undefined;

  if (session.user.role === ROLES.MANAGER && session.user.companyId !== companyId) {
    throw new Error("Você só pode criar clientes do seu escritório");
  }

  const usernameExists = await prisma.user.findUnique({ where: { username: normalizedUsername } });
  if (usernameExists) throw new Error("Username já cadastrado");

  if (normalizedEmail) {
    const emailExists = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (emailExists) throw new Error("E-mail já cadastrado");
  }

  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new Error("Escritório não encontrado");

  const passwordHash = await bcrypt.hash(password, 10);

  await prisma.user.create({
    data: {
      name,
      username: normalizedUsername,
      email: normalizedEmail ?? null,
      passwordHash,
      role: ROLES.CLIENT,
      companyId,
      acceptedTermsAt: new Date(),
    },
  });
  revalidatePath("/dashboard/clientes");
}

const clientUpdateSchema = z.object({
  name: z.string().min(2),
  username: z
    .string()
    .min(3)
    .regex(/^[a-z0-9._-]+$/i, "Username inválido"),
  email: z.string().email().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
  companyId: z.string().min(1),
});

export async function updateClient(formData: FormData) {
  const session = await requireManagerOrAdmin();
  const clientId = String(formData.get("id") ?? "");
  if (!clientId) throw new Error("Cliente inválido");

  const parsed = clientUpdateSchema.safeParse({
    name: formData.get("name"),
    username: formData.get("username"),
    email: formData.get("email") || "",
    companyId: formData.get("companyId"),
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  }
  const { name, username, email, companyId } = parsed.data;
  const normalizedUsername = username.toLowerCase().trim();
  const normalizedEmail = email ? email.toLowerCase().trim() : undefined;

  const target = await prisma.user.findUnique({ where: { id: clientId } });
  if (!target || target.role !== ROLES.CLIENT) throw new Error("Cliente não encontrado");
  if (session.user.role === ROLES.MANAGER) {
    if (!session.user.companyId) throw new Error("Sua conta não está vinculada a escritório");
    if (target.companyId !== session.user.companyId || companyId !== session.user.companyId) {
      throw new Error("Você só pode editar clientes do seu escritório");
    }
  }

  const otherUsername = await prisma.user.findFirst({
    where: { username: normalizedUsername, NOT: { id: clientId } },
  });
  if (otherUsername) throw new Error("Username já usado por outro usuário");

  if (normalizedEmail) {
    const otherEmail = await prisma.user.findFirst({
      where: { email: normalizedEmail, NOT: { id: clientId } },
    });
    if (otherEmail) throw new Error("E-mail já usado por outro usuário");
  }

  await prisma.user.update({
    where: { id: clientId },
    data: {
      name,
      username: normalizedUsername,
      email: normalizedEmail ?? null,
      companyId,
    },
  });
  revalidatePath("/dashboard/clientes");
}

export async function deleteClient(formData: FormData) {
  const session = await requireManagerOrAdmin();
  const clientId = String(formData.get("id") ?? "");
  if (!clientId) throw new Error("Cliente inválido");

  const target = await prisma.user.findUnique({ where: { id: clientId } });
  if (!target || target.role !== ROLES.CLIENT) throw new Error("Cliente não encontrado");
  if (session.user.role === ROLES.MANAGER) {
    if (!session.user.companyId || target.companyId !== session.user.companyId) {
      throw new Error("Você só pode excluir clientes do seu escritório");
    }
  }
  await prisma.user.delete({ where: { id: clientId } });
  revalidatePath("/dashboard/clientes");
}

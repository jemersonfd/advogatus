"use server";

import { prisma } from "@/lib/prisma";
import { requireManagerAdminOrUser } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { ROLES } from "@/lib/roles";
import { randomBytes } from "crypto";
import { guardAssignedUserMutation } from "@/lib/user-assignee-protection";

const clientCreateSchema = z.object({
  name: z.string().min(2),
  username: z.string().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
  email: z.string().email().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
  password: z.string().min(6).optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
  companyId: z.string().min(1),
  processDataProvider: z.enum(["DATAJUD", "JUDIT"]).optional(),
  juditTrackingDefault: z.boolean().default(false),
  phone: z.string().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
  address: z.string().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
  cpfCnpj: z.string().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
});

export async function createClient(formData: FormData) {
  const session = await requireManagerAdminOrUser();
  const parsed = clientCreateSchema.safeParse({
    name: formData.get("name"),
    username: formData.get("username") || "",
    email: formData.get("email") || "",
    password: formData.get("password") || "",
    companyId: formData.get("companyId"),
    processDataProvider: formData.get("processDataProvider") || undefined,
    juditTrackingDefault: formData.get("juditTrackingDefault") === "on",
    phone: formData.get("phone") || "",
    address: formData.get("address") || "",
    cpfCnpj: formData.get("cpfCnpj") || "",
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  }

  const { name, email, companyId, phone, address, cpfCnpj, processDataProvider, juditTrackingDefault } = parsed.data;
  let { username, password } = parsed.data;

  if (
    (session.user.role === ROLES.MANAGER || session.user.role === ROLES.USER) &&
    session.user.companyId !== companyId
  ) {
    throw new Error("Você só pode criar clientes do seu escritório");
  }

  const normalizedEmail = email ? email.toLowerCase().trim() : undefined;
  if (normalizedEmail) {
    const emailExists = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (emailExists) throw new Error("E-mail já cadastrado");
  }

  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new Error("Escritório não encontrado");
  const selectedProvider = processDataProvider ?? "DATAJUD";
  if (juditTrackingDefault && selectedProvider !== "JUDIT") {
    throw new Error("O padrão de monitoramento só pode ser ativado para clientes com Judit como fonte.");
  }

  let normalizedUsername: string;
  if (username) {
    if (!/^[a-z0-9._-]+$/i.test(username) || username.length < 3) {
      throw new Error("Username inválido (mínimo 3 caracteres, apenas letras, números e . _ -)");
    }
    normalizedUsername = username.toLowerCase().trim();
    const usernameExists = await prisma.user.findUnique({ where: { username: normalizedUsername } });
    if (usernameExists) throw new Error("Username já cadastrado");
  } else {
    normalizedUsername = `cliente.${randomBytes(6).toString("hex")}`;
  }

  const rawPassword = password ?? randomBytes(32).toString("hex");
  const passwordHash = await bcrypt.hash(rawPassword, 10);

  await prisma.user.create({
    data: {
      name,
      username: normalizedUsername,
      email: normalizedEmail ?? null,
      passwordHash,
      role: ROLES.CLIENT,
      companyId,
      phone: phone ?? null,
      address: address ?? null,
      cpfCnpj: cpfCnpj ?? null,
      processDataProvider: selectedProvider,
      juditTrackingDefault,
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
  processDataProvider: z.enum(["DATAJUD", "JUDIT"]).optional(),
  juditTrackingDefault: z.boolean().default(false),
  phone: z.string().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
  address: z.string().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
  cpfCnpj: z.string().optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
  newPassword: z.string().min(6, "Senha deve ter ao menos 6 caracteres").optional().or(z.literal("")).transform((v) => (v === "" ? undefined : v)),
});

export async function updateClient(formData: FormData) {
  const session = await requireManagerAdminOrUser();
  const clientId = String(formData.get("id") ?? "");
  if (!clientId) throw new Error("Cliente inválido");

  const parsed = clientUpdateSchema.safeParse({
    name: formData.get("name"),
    username: formData.get("username"),
    email: formData.get("email") || "",
    companyId: formData.get("companyId"),
    processDataProvider: formData.get("processDataProvider") || undefined,
    juditTrackingDefault: formData.get("juditTrackingDefault") === "on",
    phone: formData.get("phone") || "",
    address: formData.get("address") || "",
    cpfCnpj: formData.get("cpfCnpj") || "",
    newPassword: formData.get("newPassword") || "",
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  }
  const { name, username, email, companyId, phone, address, cpfCnpj, newPassword, processDataProvider, juditTrackingDefault } = parsed.data;
  const normalizedUsername = username.toLowerCase().trim();
  const normalizedEmail = email ? email.toLowerCase().trim() : undefined;

  const passwordHash = newPassword ? await bcrypt.hash(newPassword, 10) : undefined;
  await prisma.$transaction(async (tx) => {
    const target = await guardAssignedUserMutation(
      tx, session.user, clientId, { kind: "update", companyId }, true,
    );
    const company = await tx.company.findUnique({
      where: { id: companyId },
      select: { defaultDataProvider: true },
    });
    if (!company) throw new Error("Escritório não encontrado");
    const selectedProvider = processDataProvider ?? target.processDataProvider ?? "DATAJUD";
    if (juditTrackingDefault && selectedProvider !== "JUDIT") {
      throw new Error("O padrão de monitoramento só pode ser ativado para clientes com Judit como fonte.");
    }
    if (selectedProvider !== "JUDIT") {
      const inheritedActiveTrackings = await tx.process.findMany({
        where: {
          clientId,
          dataProviderOverride: null,
          juditTrackingId: { not: null },
        },
        select: { id: true },
      });
      if (inheritedActiveTrackings.length) {
        await tx.process.updateMany({
          where: { id: { in: inheritedActiveTrackings.map((process) => process.id) } },
          data: { dataProviderOverride: "JUDIT" },
        });
      }
    }

    const otherUsername = await tx.user.findFirst({
      where: { username: normalizedUsername, NOT: { id: clientId } },
    });
    if (otherUsername) throw new Error("Username já usado por outro usuário");

    if (normalizedEmail) {
      const otherEmail = await tx.user.findFirst({
        where: { email: normalizedEmail, NOT: { id: clientId } },
      });
      if (otherEmail) throw new Error("E-mail já usado por outro usuário");
    }
    await tx.user.update({
      where: { id: clientId },
      data: {
        name,
        username: normalizedUsername,
        email: normalizedEmail ?? null,
        companyId,
        phone: phone ?? null,
        address: address ?? null,
        cpfCnpj: cpfCnpj ?? null,
        processDataProvider: selectedProvider,
        juditTrackingDefault: selectedProvider === "JUDIT" && juditTrackingDefault,
        ...(passwordHash ? { passwordHash } : {}),
      },
    });
  });
  revalidatePath("/dashboard/clientes");
  revalidatePath(`/dashboard/clientes/${clientId}`);
  revalidatePath("/dashboard/processos");
  return { warning: null };
}

export async function deleteClient(formData: FormData) {
  const session = await requireManagerAdminOrUser();
  const clientId = String(formData.get("id") ?? "");
  if (!clientId) throw new Error("Cliente inválido");

  await prisma.$transaction(async (tx) => {
    await guardAssignedUserMutation(tx, session.user, clientId, { kind: "delete" }, true);
    const activeTrackings = await tx.process.findMany({
      where: { clientId, juditTrackingId: { not: null } },
      select: { id: true },
    });
    if (activeTrackings.length) {
      await tx.process.updateMany({
        where: {
          id: { in: activeTrackings.map((process) => process.id) },
          dataProviderOverride: null,
        },
        data: { dataProviderOverride: "JUDIT" },
      });
    }
    await tx.user.delete({ where: { id: clientId } });
  });
  revalidatePath("/dashboard/clientes");
}

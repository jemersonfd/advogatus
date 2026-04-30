"use server";

import { prisma } from "@/lib/prisma";
import { requireManagerOrAdmin, requireSession } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { ROLES } from "@/lib/roles";
import { isAgendaUserColorKey } from "@/lib/agenda-user-colors";

const emailField = z
  .string()
  .email()
  .optional()
  .or(z.literal(""))
  .transform((v) => (v === "" ? undefined : v));

const userCreateSchema = z.object({
  name: z.string().min(2),
  username: z
    .string()
    .min(3)
    .regex(/^[a-z0-9._-]+$/i, "Username inválido"),
  email: emailField,
  oab: z.string().trim().optional(),
  password: z.string().min(6),
  role: z.enum([ROLES.MANAGER, ROLES.USER, ROLES.CLIENT]),
  companyId: z.string().min(1),
});

export async function createUserByAdmin(formData: FormData) {
  const session = await requireManagerOrAdmin();
  const parsed = userCreateSchema.safeParse({
    name: formData.get("name"),
    username: formData.get("username"),
    email: formData.get("email") || "",
    oab: formData.get("oab") || undefined,
    password: formData.get("password"),
    role: formData.get("role"),
    companyId: formData.get("companyId"),
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  }
  const { name, username, email, oab, password, role, companyId } = parsed.data;
  const normalizedUsername = username.toLowerCase().trim();
  const normalizedEmail = email ? email.toLowerCase().trim() : undefined;
  const normalizedOab = role !== ROLES.CLIENT ? (oab?.trim() || null) : null;

  let agendaColor: string | null = null;
  if (role === ROLES.USER) {
    const raw = String(formData.get("agendaColor") ?? "").trim();
    if (!isAgendaUserColorKey(raw)) throw new Error("Escolha uma cor da agenda");
    agendaColor = raw;
  }

  if (role !== ROLES.CLIENT && !normalizedEmail) {
    throw new Error("E-mail é obrigatório para este papel");
  }

  if (session.user.role === ROLES.MANAGER && session.user.companyId !== companyId) {
    throw new Error("Você só pode criar usuários do seu escritório");
  }

  if (normalizedEmail) {
    const exists = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (exists) throw new Error("E-mail já cadastrado");
  }
  const usernameExists = await prisma.user.findUnique({ where: { username: normalizedUsername } });
  if (usernameExists) throw new Error("Username já cadastrado");

  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (!company) throw new Error("Escritório não encontrado");

  const passwordHash = await bcrypt.hash(password, 10);

  await prisma.user.create({
    data: {
      name,
      username: normalizedUsername,
      email: normalizedEmail ?? null,
      oab: normalizedOab,
      passwordHash,
      role,
      companyId,
      agendaColor,
      acceptedTermsAt: new Date(),
    },
  });
  revalidatePath("/dashboard/usuarios");
  revalidatePath("/dashboard/clientes");
  revalidatePath("/dashboard/agenda");
}

const userUpdateSchema = z.object({
  name: z.string().min(2),
  username: z
    .string()
    .min(3)
    .regex(/^[a-z0-9._-]+$/i, "Username inválido"),
  email: emailField,
  oab: z.string().trim().optional(),
  role: z.enum([ROLES.MANAGER, ROLES.USER, ROLES.CLIENT]),
  companyId: z.string().min(1),
});

export async function updateUserByAdmin(formData: FormData) {
  const session = await requireManagerOrAdmin();
  const userId = String(formData.get("id") ?? "");
  if (!userId) throw new Error("Usuário inválido");
  const parsed = userUpdateSchema.safeParse({
    name: formData.get("name"),
    username: formData.get("username"),
    email: formData.get("email") || "",
    oab: formData.get("oab") || undefined,
    role: formData.get("role"),
    companyId: formData.get("companyId"),
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  }
  const { name, username, email, oab, role, companyId } = parsed.data;
  const normalizedUsername = username.toLowerCase().trim();
  const normalizedEmail = email ? email.toLowerCase().trim() : undefined;
  const normalizedOab = role !== ROLES.CLIENT ? (oab?.trim() || null) : null;

  const rawAgendaColor = String(formData.get("agendaColor") ?? "").trim();
  const agendaColor = rawAgendaColor ? (isAgendaUserColorKey(rawAgendaColor) ? rawAgendaColor : null) : null;
  if ((role === ROLES.USER || role === ROLES.MANAGER) && !agendaColor) {
    throw new Error("Escolha uma cor da agenda");
  }

  if (role !== ROLES.CLIENT && !normalizedEmail) {
    throw new Error("E-mail é obrigatório para este papel");
  }

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw new Error("Usuário não encontrado");
  if (session.user.role === ROLES.MANAGER) {
    if (!session.user.companyId) throw new Error("Sua conta não está vinculada a escritório");
    if (target.companyId !== session.user.companyId || companyId !== session.user.companyId) {
      throw new Error("Você só pode editar usuários do seu escritório");
    }
  }

  if (normalizedEmail) {
    const other = await prisma.user.findFirst({
      where: { email: normalizedEmail, NOT: { id: userId } },
    });
    if (other) throw new Error("E-mail já usado por outro usuário");
  }
  const otherUsername = await prisma.user.findFirst({
    where: { username: normalizedUsername, NOT: { id: userId } },
  });
  if (otherUsername) throw new Error("Username já usado por outro usuário");

  await prisma.user.update({
    where: { id: userId },
    data: {
      name,
      username: normalizedUsername,
      email: normalizedEmail ?? null,
      oab: normalizedOab,
      role,
      companyId,
      agendaColor: agendaColor ?? null,
    },
  });
  revalidatePath("/dashboard/usuarios");
  revalidatePath("/dashboard/clientes");
  revalidatePath("/dashboard/agenda");
}

export async function deleteUserByAdmin(formData: FormData) {
  const session = await requireManagerOrAdmin();
  const userId = String(formData.get("id") ?? "");
  if (!userId) throw new Error("Usuário inválido");
  if (session.user.id === userId) {
    throw new Error("Não é possível excluir sua própria conta");
  }
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw new Error("Usuário não encontrado");
  if (session.user.role === ROLES.MANAGER) {
    if (!session.user.companyId || target.companyId !== session.user.companyId) {
      throw new Error("Você só pode excluir usuários do seu escritório");
    }
  }
  await prisma.user.delete({ where: { id: userId } });
  revalidatePath("/dashboard/usuarios");
  revalidatePath("/dashboard/clientes");
}

const updateMyProfileSchema = z.object({
  name: z.string().trim().min(2, "Informe seu nome"),
  email: emailField,
  phone: z.string().trim().optional().or(z.literal("")).transform((v) => (v ? v : null)),
  oab: z.string().trim().optional().or(z.literal("")).transform((v) => (v ? v : null)),
});

/** Atualiza dados do próprio usuário (perfil): nome, e-mail, telefone, OAB. */
export async function updateMyProfile(formData: FormData) {
  const session = await requireSession();
  const parsed = updateMyProfileSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email") || "",
    phone: formData.get("phone") || "",
    oab: formData.get("oab") || "",
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  }
  const { name, email, phone, oab } = parsed.data;

  // Para roles não-cliente, e-mail é obrigatório
  if (session.user.role !== ROLES.CLIENT && !email) {
    throw new Error("E-mail é obrigatório");
  }

  // Verifica unicidade de e-mail (se foi informado)
  if (email) {
    const normalizedEmail = email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing && existing.id !== session.user.id) {
      throw new Error("Já existe outro usuário com este e-mail");
    }
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: {
      name,
      email: email ? email.toLowerCase().trim() : null,
      phone,
      // OAB só faz sentido para advogados/gestores; nunca persistir para CLIENT
      oab: session.user.role === ROLES.CLIENT ? null : oab,
    },
  });

  revalidatePath("/dashboard", "layout");
}

const updateMyNotificationPrefsSchema = z.object({
  enabled: z.boolean(),
  leadMinutes: z.number().int().refine((n) => [15, 30, 45, 60].includes(n), {
    message: "Antecedência inválida",
  }),
});

/** Salva preferências de notificação do próprio usuário. */
export async function updateMyNotificationPrefs(input: { enabled: boolean; leadMinutes: number }) {
  const session = await requireSession();
  const parsed = updateMyNotificationPrefsSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  }
  await prisma.user.update({
    where: { id: session.user.id },
    data: {
      notificationsEnabled: parsed.data.enabled,
      notificationLeadMinutes: parsed.data.leadMinutes,
    },
  });
}

const changeMyPasswordSchema = z.object({
  currentPassword: z.string().min(1, "Informe a senha atual"),
  newPassword: z.string().min(6, "A nova senha precisa ter pelo menos 6 caracteres"),
});

export async function changeMyPassword(formData: FormData) {
  const session = await requireSession();
  const parsed = changeMyPasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  }
  const { currentPassword, newPassword } = parsed.data;

  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!user) throw new Error("Usuário não encontrado");

  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) throw new Error("Senha atual incorreta");

  if (currentPassword === newPassword) {
    throw new Error("A nova senha precisa ser diferente da atual");
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
}

const setUserPasswordSchema = z.object({
  id: z.string().min(1),
  newPassword: z.string().min(6, "A nova senha precisa ter pelo menos 6 caracteres"),
});

export async function setUserPasswordByAdmin(formData: FormData) {
  const session = await requireManagerOrAdmin();
  const parsed = setUserPasswordSchema.safeParse({
    id: formData.get("id"),
    newPassword: formData.get("newPassword"),
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
  }
  const { id, newPassword } = parsed.data;

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) throw new Error("Usuário não encontrado");

  if (session.user.role === ROLES.MANAGER) {
    if (!session.user.companyId || target.companyId !== session.user.companyId) {
      throw new Error("Você só pode alterar a senha de usuários do seu escritório");
    }
    if (target.role === ROLES.ADMIN) {
      throw new Error("Você não pode alterar a senha de um administrador");
    }
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({ where: { id }, data: { passwordHash } });
  revalidatePath("/dashboard/usuarios");
}

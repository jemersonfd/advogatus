"use server";

import { signIn } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import bcrypt from "bcryptjs";
import { AuthError } from "next-auth";
import { z } from "zod";

export type LoginState = { error?: string };

/**
 * Server-action login — bypasses CSRF entirely (server actions usam a
 * segurança nativa do Next.js, não dependem de cookies CSRF).
 */
export async function loginAction(
  _prev: LoginState | undefined,
  formData: FormData
): Promise<LoginState> {
  try {
    await signIn("credentials", {
      login: formData.get("login"),
      password: formData.get("password"),
      tenantToken: formData.get("tenantToken"),
      redirectTo: String(formData.get("callbackUrl") || "/dashboard"),
    });
    // signIn redireciona (lança NEXT_REDIRECT) — o return abaixo nunca é atingido
    return {};
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Login/e-mail ou senha incorretos." };
    }
    // Relança NEXT_REDIRECT para o Next.js processar o redirecionamento
    throw error;
  }
}

const registerSchema = z
  .object({
    name: z.string().min(2, "Nome deve ter pelo menos 2 caracteres"),
    username: z
      .string()
      .min(3, "Username deve ter pelo menos 3 caracteres")
      .regex(/^[a-z0-9._-]+$/i, "Username deve conter apenas letras, números, ., _ ou -"),
    email: z.string().email("E-mail inválido"),
    password: z.string().min(6, "Senha deve ter no mínimo 6 caracteres"),
    acceptTerms: z.boolean(),
  })
  .refine((data) => data.acceptTerms === true, {
    message: "Você deve aceitar os Termos de Uso e a Política de Privacidade (LGPD)",
    path: ["acceptTerms"],
  });

export type RegisterState = { error?: string; success?: boolean };

export async function registerAction(
  _prev: RegisterState | undefined,
  formData: FormData
): Promise<RegisterState> {
  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    username: formData.get("username"),
    email: formData.get("email"),
    password: formData.get("password"),
    acceptTerms: formData.get("acceptTerms") === "on",
  });

  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "Dados inválidos";
    return { error: msg };
  }

  const { name, username, email, password } = parsed.data;
  const normalizedUsername = username.toLowerCase().trim();
  const normalized = email.toLowerCase().trim();

  const exists = await prisma.user.findUnique({ where: { email: normalized } });
  if (exists) {
    return { error: "Este e-mail já está cadastrado" };
  }
  const usernameExists = await prisma.user.findUnique({ where: { username: normalizedUsername } });
  if (usernameExists) {
    return { error: "Este username já está em uso" };
  }

  const passwordHash = await bcrypt.hash(password, 10);

  await prisma.user.create({
    data: {
      name,
      username: normalizedUsername,
      email: normalized,
      passwordHash,
      role: ROLES.USER,
      acceptedTermsAt: new Date(),
    },
  });

  return { success: true };
}

import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { ROLES } from "@/lib/roles";

export async function requireSession() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  return session;
}

export async function requireAdmin() {
  const session = await requireSession();
  if (session.user.role !== ROLES.ADMIN) redirect("/dashboard");
  return session;
}

export async function requireManagerOrAdmin() {
  const session = await requireSession();
  if (session.user.role !== ROLES.ADMIN && session.user.role !== ROLES.MANAGER) {
    redirect("/dashboard");
  }
  return session;
}

export async function requireClient() {
  const session = await requireSession();
  if (session.user.role !== ROLES.CLIENT) redirect("/dashboard");
  return session;
}

export async function requireManagerAdminOrUser() {
  const session = await requireSession();
  if (
    session.user.role !== ROLES.ADMIN &&
    session.user.role !== ROLES.MANAGER &&
    session.user.role !== ROLES.USER
  ) {
    redirect("/dashboard");
  }
  return session;
}

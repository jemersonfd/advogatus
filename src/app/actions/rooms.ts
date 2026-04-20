"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";

type SessionUser = { id: string; role: string; companyId?: string | null };

async function getAuthorizedUser(): Promise<SessionUser> {
  const session = await auth();
  if (!session?.user) throw new Error("Não autenticado.");
  const user = session.user as SessionUser;
  if (user.role === ROLES.CLIENT) throw new Error("Sem permissão.");
  return user;
}

export async function createRoomAction(name: string, companyId?: string) {
  const user = await getAuthorizedUser();

  const targetCompanyId = user.role === ROLES.ADMIN ? companyId : user.companyId;
  if (!targetCompanyId) throw new Error("Empresa não informada.");

  const trimmed = name.trim().slice(0, 100);
  if (!trimmed) throw new Error("Nome da sala é obrigatório.");

  await prisma.room.create({ data: { name: trimmed, companyId: targetCompanyId } });
  revalidatePath("/dashboard/salas");
}

export async function updateRoomAction(id: string, name: string) {
  const user = await getAuthorizedUser();

  const room = await prisma.room.findUnique({ where: { id } });
  if (!room) throw new Error("Sala não encontrada.");

  if (user.role !== ROLES.ADMIN && room.companyId !== user.companyId) {
    throw new Error("Sem permissão.");
  }

  const trimmed = name.trim().slice(0, 100);
  if (!trimmed) throw new Error("Nome da sala é obrigatório.");

  await prisma.room.update({ where: { id }, data: { name: trimmed } });
  revalidatePath("/dashboard/salas");
}

export async function deleteRoomAction(id: string) {
  const user = await getAuthorizedUser();

  const room = await prisma.room.findUnique({ where: { id } });
  if (!room) throw new Error("Sala não encontrada.");

  if (user.role !== ROLES.ADMIN && room.companyId !== user.companyId) {
    throw new Error("Sem permissão.");
  }

  await prisma.room.delete({ where: { id } });
  revalidatePath("/dashboard/salas");
}

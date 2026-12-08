import { Prisma } from "@prisma/client";
import { assertValidProcessAssignees } from "./process-assignees";

export const ASSIGNED_USER_CHANGE_ERROR =
  "Este usuário é responsável por processos. Ajuste os responsáveis nos processos primeiro, antes de excluir o usuário ou alterar seu escritório/perfil.";

type Actor = { id: string; role: string; companyId?: string | null };
type Mutation =
  | { kind: "delete" }
  | { kind: "update"; role?: string; companyId?: string | null };

/** Call inside the SAME transaction as the ensuing update/delete. */
export async function guardAssignedUserMutation(
  tx: Prisma.TransactionClient,
  actor: Actor,
  userId: string,
  mutation: Mutation,
  clientOnly = false,
) {
  const allowedRoles = clientOnly ? ["ADMIN", "MANAGER", "USER"] : ["ADMIN", "MANAGER"];
  if (!allowedRoles.includes(actor.role)) throw new Error("Sem permissão para gerenciar este usuário.");
  if (mutation.kind === "delete" && actor.id === userId) {
    throw new Error("Não é possível excluir sua própria conta");
  }
  // FOR UPDATE conflicts with the FOR SHARE locks taken when assigning lawyers.
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
  const target = await tx.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, companyId: true, processDataProvider: true },
  });
  if (!target || (clientOnly && target.role !== "CLIENT")) {
    throw new Error(clientOnly ? "Cliente não encontrado" : "Usuário não encontrado");
  }
  const nextCompanyId = mutation.kind === "update" && mutation.companyId !== undefined
    ? mutation.companyId : target.companyId;
  if (actor.role !== "ADMIN" && (
    !actor.companyId || target.companyId !== actor.companyId || nextCompanyId !== actor.companyId
  )) {
    throw new Error("Você só pode gerenciar usuários do seu escritório");
  }
  const nextRole = mutation.kind === "update" ? mutation.role ?? target.role : target.role;
  if (
    mutation.kind === "delete" || nextCompanyId !== target.companyId ||
    !["MANAGER", "USER"].includes(nextRole)
  ) {
    if (await tx.processAssignee.findFirst({ where: { userId }, select: { userId: true } })) {
      throw new Error(ASSIGNED_USER_CHANGE_ERROR);
    }
  }
  return target;
}

/** Revalidate eligibility under a shared row lock before creating assignments. */
export async function lockEligibleProcessAssignees(
  tx: Prisma.TransactionClient,
  companyId: string,
  userIds: string[],
) {
  assertValidProcessAssignees(userIds, userIds);
  const company = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Company" WHERE "id" = ${companyId} FOR SHARE
  `;
  if (!company.length) throw new Error("Escritório não encontrado");
  const eligible = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "User"
    WHERE "id" IN (${Prisma.join(userIds)})
      AND "companyId" = ${companyId} AND "role" IN ('MANAGER', 'USER')
    ORDER BY "id" FOR SHARE
  `;
  assertValidProcessAssignees(userIds, eligible.map(({ id }) => id));
}

/** A company cascade must not bypass the protection on its users. */
export async function guardCompanyAssignedUserDeletion(tx: Prisma.TransactionClient, companyId: string) {
  await tx.$queryRaw`SELECT "id" FROM "Company" WHERE "id" = ${companyId} FOR UPDATE`;
  await tx.$queryRaw`
    SELECT "id" FROM "User" WHERE "companyId" = ${companyId} ORDER BY "id" FOR UPDATE
  `;
  if (await tx.processAssignee.findFirst({
    where: { user: { companyId } }, select: { userId: true },
  })) {
    throw new Error(ASSIGNED_USER_CHANGE_ERROR);
  }
}

import { prisma } from "@/lib/prisma";
import type { Session } from "next-auth";
import { ROLES } from "@/lib/roles";

export async function getDashboardMetrics(session: Session) {
  const role = session.user.role;
  const companyId = session.user.companyId;

  if (role !== ROLES.ADMIN && !companyId) {
    return {
      activeProcesses: 0,
      deadlinesSoon: 0,
      newClients: 0,
    };
  }

  const companyFilter =
    role === ROLES.ADMIN
      ? {}
      : {
          companyId: companyId!,
        };

  const soonEnd = new Date();
  soonEnd.setDate(soonEnd.getDate() + 30);
  const monthAgo = new Date();
  monthAgo.setDate(monthAgo.getDate() - 30);

  const [activeProcesses, deadlinesSoon, newClients] = await Promise.all([
    prisma.process.count({
      where: { ...companyFilter, status: "ACTIVE" },
    }),
    prisma.deadline.count({
      where: {
        ...companyFilter,
        dueDate: {
          gte: new Date(),
          lte: soonEnd,
        },
      },
    }),
    prisma.client.count({
      where: {
        ...companyFilter,
        createdAt: { gte: monthAgo },
      },
    }),
  ]);

  return { activeProcesses, deadlinesSoon, newClients };
}

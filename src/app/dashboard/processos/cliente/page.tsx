import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { redirect } from "next/navigation";
import { ClientProcessView, type ClientProcessSummary } from "@/components/processos/client-process-view";
import { ClientPortalSectionHeader } from "@/components/client-portal/section-header";

export default async function MeuProcessoPage() {
  const session = await requireSession();
  const { role, id: userId, companyId: userCompanyId } = session.user;

  if (role !== ROLES.CLIENT) redirect("/dashboard/processos");

  const [rawProcesses, company, currentUser] = await Promise.all([
    prisma.process.findMany({
      where: {
        companyId: userCompanyId ?? "__none__",
        OR: [
          { clientId: userId },
          { interestedClients: { some: { userId } } },
        ],
      },
      orderBy: { createdAt: "desc" },
      include: {
        assignees: { include: { user: { select: { name: true } } } },
        parties: { orderBy: [{ pole: "asc" }, { sortOrder: "asc" }], select: { pole: true, name: true } },
        _count: { select: { steps: { where: { visibleToClient: true } } } },
        steps: {
          where: { visibleToClient: true },
          orderBy: { occurredAt: "desc" },
          take: 1,
          select: { occurredAt: true },
        },
      },
    }),
    prisma.company.findUnique({
      where: { id: userCompanyId ?? "__none__" },
      select: { name: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { name: true },
    }),
  ]);

  const processes: ClientProcessSummary[] = rawProcesses.map((p) => ({
    id: p.id,
    title: p.title,
    number: p.number,
    status: p.status,
    assigneeNames: p.assignees.map((a) => a.user.name),
    parties: p.parties.map((pp) => ({ pole: pp.pole as "ACTIVE" | "PASSIVE", name: pp.name })),
    createdAt: p.createdAt.toISOString(),
    legalArea: p.legalArea,
    phase: p.phase,
    tribunal: p.tribunal,
    vara: p.vara,
    stepCount: p._count.steps,
    lastStepAt: p.steps[0]?.occurredAt.toISOString() ?? null,
  }));

  return (
    <div className="mx-auto max-w-4xl">
      <ClientPortalSectionHeader title="Meus Processos" />
      <ClientProcessView
        processes={processes}
        officeName={company?.name ?? ""}
        clientName={currentUser?.name ?? ""}
      />
    </div>
  );
}

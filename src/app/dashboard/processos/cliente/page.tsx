import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { redirect } from "next/navigation";
import { ClientProcessView, type ClientProcessItem } from "@/components/processos/client-process-view";
import { ClientPortalSectionHeader } from "@/components/client-portal/section-header";

export default async function MeuProcessoPage() {
  const session = await requireSession();
  const { role, id: userId, companyId: userCompanyId } = session.user;

  if (role !== ROLES.CLIENT) redirect("/dashboard/processos");

  const rawProcesses = await prisma.process.findMany({
    where: {
      clientId: userId,
      companyId: userCompanyId ?? "__none__",
    },
    orderBy: { createdAt: "desc" },
    include: {
      assignees: { include: { user: { select: { name: true } } } },
      steps: {
        where: { visibleToClient: true },
        orderBy: { sortOrder: "asc" },
        include: {
          documents: {
            orderBy: { createdAt: "desc" },
            include: { uploadedBy: { select: { name: true } } },
          },
        },
      },
    },
  });

  const processes: ClientProcessItem[] = rawProcesses.map((p) => ({
    id: p.id,
    title: p.title,
    number: p.number,
    status: p.status,
    assigneeNames: p.assignees.map((a) => a.user.name),
    createdAt: p.createdAt.toISOString(),
    caseValue: p.caseValueVisible ? p.caseValue : null,
    phase: p.phase,
    legalArea: p.legalArea,
    tribunal: p.tribunal,
    vara: p.vara,
    lastDatajudSyncAt: p.lastDatajudSyncAt ? p.lastDatajudSyncAt.toISOString() : null,
    steps: p.steps.map((s) => ({
      id: s.id,
      title: s.title,
      description: s.description,
      occurredAt: s.occurredAt.toISOString(),
      visibleToClient: s.visibleToClient,
      sortOrder: s.sortOrder,
      source: s.source,
      documents: s.documents.map((d) => ({
        id: d.id,
        name: d.name,
        mimeType: d.mimeType,
        size: d.size,
        createdAt: d.createdAt.toISOString(),
        uploadedByName: d.uploadedBy?.name ?? null,
      })),
    })),
  }));

  return (
    <div className="mx-auto max-w-4xl">
      <ClientPortalSectionHeader title="Meus Processos" />
      <ClientProcessView processes={processes} />
    </div>
  );
}

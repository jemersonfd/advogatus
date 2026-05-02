import { auth } from "@/auth";
import { redirect, notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { PjeProcessDetail } from "@/components/pje/pje-process-detail";

export default async function PjeProcessDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const user = session.user as { id: string; role: string; companyId?: string | null };
  if (
    user.role !== ROLES.ADMIN &&
    user.role !== ROLES.MANAGER &&
    user.role !== ROLES.USER
  ) {
    redirect("/dashboard");
  }

  const { id } = await params;
  const proc = await prisma.pjeProcess.findUnique({
    where: { id },
    include: {
      company: { select: { id: true, name: true } },
      client: { select: { id: true, name: true } },
      assignees: {
        select: { user: { select: { id: true, name: true } } },
      },
      movements: {
        orderBy: { dataHora: "desc" },
        take: 200,
      },
    },
  });

  if (!proc) notFound();

  // Defesa em profundidade: somente ADMIN ou membros do próprio escritório
  if (user.role !== ROLES.ADMIN && proc.companyId !== user.companyId) {
    notFound();
  }

  const [clients, lawyers] = await Promise.all([
    prisma.user.findMany({
      where: { companyId: proc.companyId, role: ROLES.CLIENT },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.user.findMany({
      where: {
        companyId: proc.companyId,
        role: { in: [ROLES.ADMIN, ROLES.MANAGER, ROLES.USER] },
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return (
    <div className="mx-auto max-w-4xl">
      <PjeProcessDetail
        process={{
          id: proc.id,
          numeroCnj: proc.numeroCnj,
          tribunalLabel: proc.tribunalLabel,
          classe: proc.classe,
          assuntos: proc.assuntos,
          orgaoJulgador: proc.orgaoJulgador,
          grau: proc.grau,
          formato: proc.formato,
          sistema: proc.sistema,
          nivelSigilo: proc.nivelSigilo,
          dataAjuizamento: proc.dataAjuizamento
            ? proc.dataAjuizamento.toISOString()
            : null,
          status: proc.status,
          lastSyncedAt: proc.lastSyncedAt
            ? proc.lastSyncedAt.toISOString()
            : null,
          lastSyncError: proc.lastSyncError,
          companyId: proc.companyId,
          companyName: proc.company?.name ?? null,
          clientId: proc.clientId,
          clientName: proc.client?.name ?? null,
          assignees: proc.assignees.map((a) => ({
            id: a.user.id,
            name: a.user.name,
          })),
          movements: proc.movements.map((m) => ({
            id: m.id,
            codigo: m.codigo,
            nome: m.nome,
            dataHora: m.dataHora.toISOString(),
            visibleToClient: m.visibleToClient,
          })),
        }}
        clients={clients}
        lawyers={lawyers}
      />
    </div>
  );
}

import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { serializeProcessMoney } from "@/lib/process-money";
import { ROLES } from "@/lib/roles";
import { redirect, notFound } from "next/navigation";
import { ProcessCard, type ClientProcessItem } from "@/components/processos/client-process-view";
import Link from "next/link";

export default async function ClientProcessDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { role, id: userId, companyId: userCompanyId } = session.user;

  if (role !== ROLES.CLIENT) redirect("/dashboard/processos");

  const { id } = await params;

  const raw = await prisma.process.findFirst({
    where: {
      id,
      companyId: userCompanyId ?? "__none__",
      OR: [
        { clientId: userId },
        { interestedClients: { some: { userId } } },
      ],
    },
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

  if (!raw) notFound();

  const storedProviderMetadata =
    raw.providerMetadata && typeof raw.providerMetadata === "object" && !Array.isArray(raw.providerMetadata)
      ? Object.fromEntries(Object.entries(raw.providerMetadata).filter((entry): entry is [string, string] => typeof entry[1] === "string"))
      : {};
  const legacyDatajudMetadata = Object.fromEntries(
    [
      ["Classe", raw.caseClassDescription],
      ["Assuntos", raw.pjeAssuntos],
      ["Órgão julgador", raw.judicialBody],
      ["Grau", raw.courtInstance],
      ["Formato", raw.pjeFormato],
      ["Sistema", raw.pjeSistema],
      ["Ajuizamento", raw.filingDate?.toISOString() ?? null],
    ].filter((entry): entry is [string, string] => !!entry[1])
  );

  const process: ClientProcessItem = {
    id: raw.id,
    title: raw.title,
    number: raw.number,
    status: raw.status,
    assigneeNames: raw.assignees.map((a) => a.user.name),
    createdAt: raw.createdAt.toISOString(),
    caseValue: raw.caseValueVisible ? serializeProcessMoney(raw.caseValue) : null,
    phase: raw.phase,
    legalArea: raw.legalArea,
    tribunal: raw.tribunal,
    vara: raw.vara,
    lastDatajudSyncAt: raw.lastDatajudSyncAt ? raw.lastDatajudSyncAt.toISOString() : null,
    lastSyncProvider:
      raw.lastSyncProvider === "DATAJUD" || raw.lastSyncProvider === "JUDIT"
        ? raw.lastSyncProvider
        : raw.lastDatajudSyncAt
        ? "DATAJUD"
        : null,
    lastProviderSyncAt: (raw.lastProviderSyncAt ?? raw.lastDatajudSyncAt)?.toISOString() ?? null,
    providerMetadata:
      Object.keys(storedProviderMetadata).length > 0 ? storedProviderMetadata : legacyDatajudMetadata,
    steps: raw.steps.map((s) => ({
      id: s.id,
      title: s.title,
      description: s.source === "JUDIT" ? null : s.description,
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
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href="/dashboard/processos/cliente"
          className="inline-flex w-fit items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 5l-7 7 7 7" />
          </svg>
          Voltar para Meus Processos
        </Link>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-white">Detalhes do Processo</h1>
      </div>
      <ProcessCard proc={process} />
    </div>
  );
}

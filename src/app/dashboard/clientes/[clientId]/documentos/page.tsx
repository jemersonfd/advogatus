import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { notFound } from "next/navigation";
import { DocumentsCrud } from "@/components/crud/documents-crud";
import { ClientSectionHeader } from "@/components/dashboard/client-section-header";

export default async function ClientDocumentosPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const { clientId } = await params;
  const session = await requireManagerOrAdmin();
  const isAdmin = session.user.role === ROLES.ADMIN;
  const managerCompanyId = session.user.companyId;

  const [client, documents] = await Promise.all([
    prisma.user.findUnique({ where: { id: clientId, role: ROLES.CLIENT } }),
    prisma.document.findMany({
      where: { clientId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        mimeType: true,
        size: true,
        createdAt: true,
        uploadedBy: { select: { name: true } },
      },
    }),
  ]);
  if (!client) notFound();
  if (!isAdmin && client.companyId !== managerCompanyId) notFound();

  return (
    <div className="mx-auto max-w-5xl">
      <ClientSectionHeader clientId={clientId} clientName={client.name} title="Documentos" />
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <DocumentsCrud
          initialDocs={documents.map((d) => ({ ...d, createdAt: new Date(d.createdAt) }))}
          canDelete={true}
          clientId={clientId}
        />
      </div>
    </div>
  );
}

import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { notFound } from "next/navigation";
import { ClientSectionHeader } from "@/components/dashboard/client-section-header";
import { ClientDadosForm } from "@/components/dashboard/client-dados-form";

export default async function ClientDadosPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const { clientId } = await params;
  const session = await requireManagerOrAdmin();
  const isAdmin = session.user.role === ROLES.ADMIN;
  const managerCompanyId = session.user.companyId;

  const [client, companies] = await Promise.all([
    prisma.user.findUnique({
      where: { id: clientId, role: ROLES.CLIENT },
      include: { company: true },
    }),
    isAdmin
      ? prisma.company.findMany({ orderBy: { name: "asc" } })
      : prisma.company.findMany({
          where: { id: managerCompanyId ?? "__none__" },
          orderBy: { name: "asc" },
        }),
  ]);

  if (!client) notFound();
  if (!isAdmin && client.companyId !== managerCompanyId) notFound();

  const clientItem = {
    id: client.id,
    name: client.name,
    username: client.username,
    email: client.email,
    phone: client.phone,
    cpfCnpj: client.cpfCnpj,
    address: client.address,
    companyId: client.companyId,
    companyName: client.company?.name ?? null,
    processDataProvider: (client.processDataProvider === "JUDIT" ? "JUDIT" : "DATAJUD") as "DATAJUD" | "JUDIT",
    juditTrackingDefault: client.juditTrackingDefault,
  };

  return (
    <div className="mx-auto max-w-5xl">
      <ClientSectionHeader clientId={clientId} clientName={client.name} title="Dados" />
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <ClientDadosForm
          client={clientItem}
          companies={companies.map((c) => ({
            id: c.id,
            name: c.name,
            defaultDataProvider: c.defaultDataProvider === "JUDIT" ? "JUDIT" : "DATAJUD",
          }))}
          canSelectCompany={isAdmin}
          clientId={clientId}
        />
      </div>
    </div>
  );
}

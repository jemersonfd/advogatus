import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { notFound } from "next/navigation";
import { ClientSectionHeader } from "@/components/dashboard/client-section-header";

export default async function ClientDadosPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const { clientId } = await params;
  const session = await requireManagerOrAdmin();
  const isAdmin = session.user.role === ROLES.ADMIN;
  const managerCompanyId = session.user.companyId;

  const client = await prisma.user.findUnique({
    where: { id: clientId, role: ROLES.CLIENT },
  });
  if (!client) notFound();
  if (!isAdmin && client.companyId !== managerCompanyId) notFound();

  return (
    <div className="mx-auto max-w-5xl">
      <ClientSectionHeader clientId={clientId} clientName={client.name} title="Dados" />
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="grid gap-5 sm:grid-cols-2">
          <InfoField label="Nome" value={client.name} />
          <InfoField label="Usuário" value={`@${client.username}`} />
          {client.email && <InfoField label="E-mail" value={client.email} />}
          {client.phone && <InfoField label="Telefone" value={client.phone} />}
          {client.cpfCnpj && <InfoField label="CPF / CNPJ" value={client.cpfCnpj} />}
          {client.address && (
            <div className="sm:col-span-2">
              <InfoField label="Endereço" value={client.address} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function InfoField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500">
        {label}
      </p>
      <p className="mt-1 text-sm text-slate-800 dark:text-zinc-200">{value}</p>
    </div>
  );
}

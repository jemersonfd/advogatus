import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { ClientPortalSectionHeader } from "@/components/client-portal/section-header";

export default async function MyDadosPage() {
  const session = await requireSession();
  if (session.user.role !== ROLES.CLIENT) redirect("/dashboard");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
  });
  if (!user) redirect("/dashboard");

  return (
    <div className="mx-auto max-w-5xl">
      <ClientPortalSectionHeader title="Dados" />
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="grid gap-5 sm:grid-cols-2">
          <InfoField label="Nome" value={user.name} />
          <InfoField label="Usuário" value={`@${user.username}`} />
          {user.email && <InfoField label="E-mail" value={user.email} />}
          {user.phone && <InfoField label="Telefone" value={user.phone} />}
          {user.cpfCnpj && <InfoField label="CPF / CNPJ" value={user.cpfCnpj} />}
          {user.address && (
            <div className="sm:col-span-2">
              <InfoField label="Endereço" value={user.address} />
            </div>
          )}
        </div>
        <p className="mt-6 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-500 dark:bg-zinc-800 dark:text-zinc-400">
          Para atualizar nome, e-mail, telefone ou senha, vá em{" "}
          <Link
            href="/dashboard/perfil"
            className="font-semibold text-brand underline decoration-brand/40 underline-offset-2 hover:text-brand-600"
          >
            Conta
          </Link>
          .
        </p>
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

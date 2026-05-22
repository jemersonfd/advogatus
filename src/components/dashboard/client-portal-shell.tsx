import Link from "next/link";
import type { ComponentType, SVGProps } from "react";

type ClientPortalClient = {
  id: string;
  name: string;
  username: string;
  email: string | null;
  phone: string | null;
  cpfCnpj: string | null;
  companyName: string | null;
};

type SectionDef = {
  href: string;
  title: string;
  description: string;
  count?: number;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  iconBubble: string;
};

/**
 * "Hub" do portal do cliente: mesma estética do `ClientDetailShell` (hero +
 * grade de cards), porém em modo auto-serviço.
 *
 * Diferenças vs. `ClientDetailShell`:
 *  - sem botão "Editar dados" (cliente edita pelo `/dashboard/perfil`);
 *  - sem link "Voltar" para a lista de clientes (cliente não tem essa lista);
 *  - hrefs apontam para as rotas `/dashboard/cliente/...` e
 *    `/dashboard/processos/cliente`;
 *  - card extra "Conta" → `/dashboard/perfil`.
 */
export function ClientPortalShell({
  client,
  counts,
}: {
  client: ClientPortalClient;
  counts: {
    contacts: number;
    documents: number;
    contracts: number;
    agreements: number;
    processes: number;
    events: number;
  };
}) {
  const sections: SectionDef[] = [
    {
      href: "/dashboard/cliente/dados",
      title: "Dados",
      description: "Informações pessoais, contato e identificação",
      icon: UserIcon,
      iconBubble: "bg-brand-50 text-brand dark:bg-brand-500/15 dark:text-brand-300",
    },
    {
      href: "/dashboard/cliente/agenda",
      title: "Agenda",
      description: "Seus compromissos e reuniões agendadas com o escritório",
      count: counts.events,
      icon: AgendaIcon,
      iconBubble: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400",
    },
    {
      href: "/dashboard/cliente/contatos",
      title: "Contatos",
      description: "Pessoas relacionadas — familiares, sócios, parceiros",
      count: counts.contacts,
      icon: PhoneIcon,
      iconBubble: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
    },
    {
      href: "/dashboard/cliente/documentos",
      title: "Documentos",
      description: "Procurações, RG, comprovantes e arquivos",
      count: counts.documents,
      icon: DocumentIcon,
      iconBubble: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400",
    },
    {
      href: "/dashboard/cliente/contratos",
      title: "Contratos",
      description: "Contratos formalizados com o escritório",
      count: counts.contracts,
      icon: ContractIcon,
      iconBubble: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
    },
    {
      href: "/dashboard/cliente/financeiro",
      title: "Financeiro",
      description: "Valores, entradas e parcelamento dos seus acordos",
      count: counts.agreements,
      icon: AgreementIcon,
      iconBubble: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400",
    },
    {
      href: "/dashboard/processos/cliente",
      title: "Processos",
      description: "Acompanhe o andamento dos seus processos jurídicos",
      count: counts.processes,
      icon: ProcessIcon,
      iconBubble: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400",
    },
    {
      href: "/dashboard/perfil",
      title: "Conta",
      description: "Seus dados pessoais, senha e preferências de notificação",
      icon: AccountIcon,
      iconBubble: "bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-200",
    },
  ];

  const initials = client.name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return (
    <div className="space-y-6">
      {/* Header card: avatar + nome + status + dados primários */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:gap-5 sm:text-left">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xl font-bold text-brand sm:h-16 sm:w-16 sm:text-base dark:bg-brand-500/15 dark:text-brand-300">
            {initials || "?"}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h1 className="text-lg font-semibold text-slate-900 sm:text-xl dark:text-white">
                {client.name}
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Ativo
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-400 dark:text-zinc-500">@{client.username}</p>

            <div className="mt-4 grid grid-cols-2 gap-3 text-left text-sm sm:mt-3 lg:grid-cols-3">
              {client.email && <PrimaryFact label="E-mail" value={client.email} />}
              {client.phone && <PrimaryFact label="Telefone" value={client.phone} />}
              {client.cpfCnpj && <PrimaryFact label="CPF / CNPJ" value={client.cpfCnpj} />}
              {client.companyName && <PrimaryFact label="Escritório" value={client.companyName} />}
            </div>
          </div>
        </div>
      </div>

      {/* Grade de cards de seção */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sections.map((s) => {
          const Icon = s.icon;
          return (
            <Link
              key={s.href}
              href={s.href}
              className="group relative flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-brand/40 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${s.iconBubble}`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-800 dark:text-zinc-100">
                    {s.title}
                  </h3>
                  {s.count !== undefined && s.count > 0 && (
                    <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {s.count}
                    </span>
                  )}
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-zinc-400">
                  {s.description}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function PrimaryFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500">
        {label}
      </p>
      <p className="mt-0.5 truncate text-sm text-slate-700 dark:text-zinc-200">{value}</p>
    </div>
  );
}

function UserIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
    </svg>
  );
}

function PhoneIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 0 1-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.272.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z" />
    </svg>
  );
}

function DocumentIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
    </svg>
  );
}

function ContractIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 0 0 2.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 0 0-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25ZM6.75 12h.008v.008H6.75V12Zm0 3h.008v.008H6.75V15Zm0 3h.008v.008H6.75V18Z" />
    </svg>
  );
}

function AgreementIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M12 6v12m4-9H9.5a2.5 2.5 0 0 0 0 5h5a2.5 2.5 0 0 1 0 5H7" />
      <circle cx="12" cy="12" r="9.5" />
    </svg>
  );
}

function ProcessIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M15.5 2.5a2.12 2.12 0 0 1 3 3L12 12l-4 1 1-4Z" />
    </svg>
  );
}

function AccountIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M5.5 21a6.5 6.5 0 0 1 13 0" />
      <path d="m18 14 1 1 3-3" />
    </svg>
  );
}

function AgendaIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
      <path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01" />
    </svg>
  );
}

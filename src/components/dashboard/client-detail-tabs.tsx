"use client";

import { useState, type ComponentType, type SVGProps } from "react";
import Link from "next/link";
import { ContactsCrud } from "@/components/crud/contacts-crud";
import { DocumentsCrud } from "@/components/crud/documents-crud";
import { ContractsCrud, type ContractItem } from "@/components/crud/contracts-crud";
import { ClientEditForm, type ClientItem } from "@/components/crud/clients-crud";
import { AppModal } from "@/components/ui/app-modal";

type Company = { id: string; name: string };

type DocItem = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: Date;
  uploadedBy: { name: string } | null;
};

type ContactItem = {
  id: string;
  name: string;
  phone: string;
  relationship: string | null;
  role: string;
  companyId: string;
  companyName: string | null;
};

type SectionId = "dados" | "contatos" | "documentos" | "contratos";

type SectionDef = {
  id: SectionId;
  title: string;
  description: string;
  count?: number;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  /** Tailwind utility classes for the icon "bubble" (background + icon color). */
  iconBubble: string;
};

export function ClientDetailTabs({
  client,
  contacts,
  initialDocs,
  companies,
  canSelectCompany,
  clientId,
  companyId,
  contracts,
}: {
  client: ClientItem;
  contacts: ContactItem[];
  initialDocs: DocItem[];
  companies: Company[];
  canSelectCompany: boolean;
  clientId: string;
  companyId: string;
  contracts: ContractItem[];
}) {
  const [activeSection, setActiveSection] = useState<SectionId>("dados");
  const [editOpen, setEditOpen] = useState(false);

  const sections: SectionDef[] = [
    {
      id: "dados",
      title: "Dados",
      description: "Informações pessoais, contato e identificação do cliente",
      icon: UserIcon,
      iconBubble: "bg-brand-50 text-brand dark:bg-brand-500/15 dark:text-brand-300",
    },
    {
      id: "contatos",
      title: "Contatos",
      description: "Pessoas relacionadas — familiares, sócios, parceiros",
      count: contacts.length,
      icon: PhoneIcon,
      iconBubble: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
    },
    {
      id: "documentos",
      title: "Documentos",
      description: "Procurações, RG, comprovantes e arquivos do cliente",
      count: initialDocs.length,
      icon: DocumentIcon,
      iconBubble: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400",
    },
    {
      id: "contratos",
      title: "Contratos",
      description: "Honorários, parcelas e contratos formalizados",
      count: contracts.length,
      icon: ContractIcon,
      iconBubble: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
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
      {/* Voltar */}
      <div>
        <Link
          href="/dashboard/clientes"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        >
          <BackIcon />
          Clientes
        </Link>
      </div>

      {/* Header card: avatar + nome + status + dados primários */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:gap-5 sm:text-left">
          {/* Avatar */}
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xl font-bold text-brand sm:h-16 sm:w-16 sm:text-base dark:bg-brand-500/15 dark:text-brand-300">
            {initials || "?"}
          </div>

          {/* Bloco principal */}
          <div className="min-w-0 flex-1">
            {/* Nome + badge */}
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

            {/* Dados primários — empilhados no mobile, linha no desktop */}
            <div className="mt-4 grid gap-3 text-sm sm:mt-3 sm:grid-cols-2 lg:grid-cols-3">
              {client.email && <PrimaryFact label="E-mail" value={client.email} />}
              {client.phone && <PrimaryFact label="Telefone" value={client.phone} />}
              {client.cpfCnpj && <PrimaryFact label="CPF / CNPJ" value={client.cpfCnpj} />}
              {client.companyName && <PrimaryFact label="Escritório" value={client.companyName} />}
            </div>
          </div>

          {/* Editar — full-width no mobile, à direita no desktop */}
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="flex w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-800 sm:w-auto dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <EditIcon />
            Editar dados
          </button>
        </div>
      </div>

      {/* Grade de cards de seção (navegação) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {sections.map((s) => {
          const Icon = s.icon;
          const isActive = activeSection === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveSection(s.id)}
              aria-pressed={isActive}
              className={`group relative flex items-start gap-3 rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:border-brand/40 hover:shadow-md dark:bg-zinc-900 ${
                isActive
                  ? "border-brand ring-2 ring-brand/20 dark:border-brand-400 dark:ring-brand-400/20"
                  : "border-slate-200 dark:border-zinc-800"
              }`}
            >
              {/* Ícone */}
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${s.iconBubble}`}
              >
                <Icon className="h-5 w-5" />
              </div>
              {/* Texto */}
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
            </button>
          );
        })}
      </div>

      {/* Conteúdo da seção ativa */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        {activeSection === "dados" && (
          <div className="p-5 sm:p-6">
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
        )}
        {activeSection === "contatos" && (
          <div className="p-5 sm:p-6">
            <ContactsCrud
              contacts={contacts}
              companies={companies}
              canSelectCompany={false}
              clientId={clientId}
            />
          </div>
        )}
        {activeSection === "documentos" && (
          <div className="p-5 sm:p-6">
            <DocumentsCrud
              initialDocs={initialDocs}
              canDelete={true}
              clientId={clientId}
            />
          </div>
        )}
        {activeSection === "contratos" && (
          <div className="p-5 sm:p-6">
            <ContractsCrud
              contracts={contracts}
              clientId={clientId}
              companyId={companyId}
              docs={initialDocs.map((d) => ({ id: d.id, name: d.name }))}
            />
          </div>
        )}
      </div>

      {/* Modal de edição */}
      <AppModal open={editOpen} onClose={() => setEditOpen(false)} title="Editar cliente">
        <ClientEditForm
          client={client}
          companies={companies}
          canSelectCompany={canSelectCompany}
          onSubmitted={() => setEditOpen(false)}
        />
      </AppModal>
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

function BackIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 12H5M12 5l-7 7 7 7" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" />
    </svg>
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

"use client";

import { useState } from "react";
import Link from "next/link";
import { ContactsCrud } from "@/components/crud/contacts-crud";
import { DocumentsCrud } from "@/components/crud/documents-crud";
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

type TabId = "dados" | "contatos" | "documentos";

export function ClientDetailTabs({
  client,
  contacts,
  initialDocs,
  companies,
  canSelectCompany,
  clientId,
}: {
  client: ClientItem;
  contacts: ContactItem[];
  initialDocs: DocItem[];
  companies: Company[];
  canSelectCompany: boolean;
  clientId: string;
}) {
  const [activeTab, setActiveTab] = useState<TabId>("dados");
  const [editOpen, setEditOpen] = useState(false);

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: "dados", label: "Dados" },
    { id: "contatos", label: "Contatos", count: contacts.length },
    { id: "documentos", label: "Documentos", count: initialDocs.length },
  ];

  const initials = client.name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return (
    <div className="space-y-6">
      {/* Back link */}
      <div>
        <Link
          href="/dashboard/clientes"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <BackIcon />
          Clientes
        </Link>
      </div>

      {/* Client card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Client header */}
        <div className="flex items-center gap-4 border-b border-slate-100 px-6 py-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold text-slate-900">{client.name}</h1>
            <p className="text-sm text-slate-400">@{client.username}</p>
          </div>
          {client.companyName && (
            <span className="hidden sm:inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              {client.companyName}
            </span>
          )}
        </div>

        {/* Tab bar */}
        <div className="flex border-b border-slate-100 px-6">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`mr-6 flex items-center gap-2 border-b-2 pb-3 pt-3 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? "border-brand text-brand"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              {tab.label}
              {tab.count !== undefined && tab.count > 0 && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab: Dados */}
        {activeTab === "dados" && (
          <div className="p-6">
            <div className="grid gap-6 sm:grid-cols-2">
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
              {client.companyName && <InfoField label="Escritório" value={client.companyName} />}
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-800"
              >
                <EditIcon />
                Editar dados
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Tab: Contatos */}
      {activeTab === "contatos" && (
        <ContactsCrud
          contacts={contacts}
          companies={companies}
          canSelectCompany={false}
          clientId={clientId}
        />
      )}

      {/* Tab: Documentos */}
      {activeTab === "documentos" && (
        <DocumentsCrud
          initialDocs={initialDocs}
          canDelete={true}
          clientId={clientId}
        />
      )}

      {/* Edit modal */}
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

function InfoField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 text-sm text-slate-800">{value}</p>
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

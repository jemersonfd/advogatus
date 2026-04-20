"use client";

import { useState } from "react";
import Link from "next/link";
import { ContactsCrud } from "@/components/crud/contacts-crud";
import { DocumentsCrud } from "@/components/crud/documents-crud";

type ClientData = {
  id: string;
  name: string;
  username: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  cpfCnpj: string | null;
  companyName: string | null;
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

type DocItem = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: Date;
  uploadedBy: { name: string } | null;
};

type Company = { id: string; name: string };

type TabId = "dados" | "contatos" | "documentos";

export function ClientDetailTabs({
  client,
  contacts,
  initialDocs,
  companies,
  clientId,
}: {
  client: ClientData;
  contacts: ContactItem[];
  initialDocs: DocItem[];
  companies: Company[];
  clientId: string;
}) {
  const [activeTab, setActiveTab] = useState<TabId>("dados");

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
      {/* Back + Header */}
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard/clientes"
          className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <BackIcon />
          Clientes
        </Link>
      </div>

      {/* Client card header */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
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
              className={`relative flex items-center gap-2 border-b-2 px-1 pb-3 pt-3 text-sm font-medium transition-colors mr-6 ${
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
          <div className="grid gap-6 p-6 sm:grid-cols-2">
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

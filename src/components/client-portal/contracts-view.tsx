"use client";

import { useState } from "react";
import { formatDate } from "@/lib/installments";

type LinkedAgreement = { id: string; name: string };

type ContractItem = {
  id: string;
  name: string;
  startDate: Date;
  documentId: string | null;
  documentName: string | null;
  linkedAgreements: LinkedAgreement[];
};

/**
 * Lista de contratos em modo somente-leitura para o portal do cliente.
 * Sem botões de novo/editar/excluir; o documento associado pode ser baixado.
 */
export function ContractsView({ contracts }: { contracts: ContractItem[] }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="border-b border-slate-100 px-6 py-5 dark:border-zinc-800">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Contratos</h2>
        <p className="mt-0.5 text-sm text-slate-400 dark:text-zinc-500">
          {contracts.length} {contracts.length === 1 ? "contrato" : "contratos"}
        </p>
      </div>

      {contracts.length === 0 ? (
        <div className="m-5 flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-200 py-14 text-center dark:border-zinc-700">
          <EmptyIcon />
          <p className="text-sm font-medium text-slate-500 dark:text-zinc-400">
            Nenhum contrato cadastrado
          </p>
          <p className="text-xs text-slate-400 dark:text-zinc-500">
            Os contratos formalizados pelo escritório aparecerão aqui.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile: cards */}
          <div className="grid gap-4 p-5 sm:hidden">
            {contracts.map((c) => (
              <ContractCard key={c.id} contract={c} />
            ))}
          </div>

          {/* Desktop: table */}
          <div className="hidden sm:block">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 dark:border-zinc-800 dark:bg-zinc-800/50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                    Contrato
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                    Início
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                    Documento
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                    Acordos
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {contracts.map((c) => (
                  <ContractRow key={c.id} contract={c} />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function ContractRow({ contract }: { contract: ContractItem }) {
  return (
    <tr className="transition hover:bg-slate-50 dark:hover:bg-zinc-800/40">
      <td className="px-6 py-3">
        <p className="font-semibold text-slate-900 dark:text-zinc-100">{contract.name}</p>
      </td>
      <td className="px-4 py-3 text-slate-600 dark:text-zinc-300">
        {formatDate(contract.startDate)}
      </td>
      <td className="px-4 py-3">
        {contract.documentId && contract.documentName ? (
          <DocumentDownloadLink id={contract.documentId} name={contract.documentName} />
        ) : (
          <span className="text-slate-300 dark:text-zinc-600">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        <AgreementBadges items={contract.linkedAgreements} />
      </td>
    </tr>
  );
}

function ContractCard({ contract }: { contract: ContractItem }) {
  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="p-5 pb-4">
        <p className="truncate font-semibold text-slate-900 dark:text-zinc-100">{contract.name}</p>
        <p className="mt-0.5 text-xs text-slate-400 dark:text-zinc-500">
          Desde {formatDate(contract.startDate)}
        </p>
      </div>

      <div className="border-t border-slate-100 px-5 py-3 dark:border-zinc-800">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500">
          Acordos vinculados
        </p>
        <AgreementBadges items={contract.linkedAgreements} />
      </div>

      {contract.documentId && contract.documentName && (
        <div className="border-t border-slate-100 px-5 py-3 dark:border-zinc-800">
          <DocumentDownloadLink id={contract.documentId} name={contract.documentName} />
        </div>
      )}
    </div>
  );
}

function AgreementBadges({ items }: { items: LinkedAgreement[] }) {
  if (items.length === 0) return <span className="text-slate-300 dark:text-zinc-600">—</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((a) => (
        <span
          key={a.id}
          className="inline-flex max-w-[200px] items-center gap-1 truncate rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
          title={a.name}
        >
          <span className="truncate">{a.name}</span>
        </span>
      ))}
    </div>
  );
}

function DocumentDownloadLink({ id, name }: { id: string; name: string }) {
  const [error, setError] = useState<string | null>(null);

  async function handleDownload() {
    setError(null);
    try {
      const res = await fetch(`/api/documents/download?id=${id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Falha ao obter URL de download.");
      const a = document.createElement("a");
      a.href = data.url;
      a.download = name;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao baixar documento");
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={handleDownload}
        className="flex items-center gap-1.5 text-left transition hover:opacity-70"
        title="Baixar documento"
      >
        <DocIcon />
        <span className="max-w-[180px] truncate text-xs font-medium text-brand underline decoration-brand/40 underline-offset-2">
          {name}
        </span>
        <DownloadIcon />
      </button>
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

function DocIcon() {
  return (
    <svg
      className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-zinc-500"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg
      className="h-3 w-3 shrink-0 text-slate-400 dark:text-zinc-500"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function EmptyIcon() {
  return (
    <svg
      className="h-10 w-10 text-slate-200 dark:text-zinc-700"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  );
}

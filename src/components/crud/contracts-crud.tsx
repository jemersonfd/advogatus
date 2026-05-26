"use client";

import { useState, type FormEvent } from "react";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import {
  createContract,
  updateContract,
  deleteContract,
} from "@/app/actions/contracts";
import { formatDate, toDateInputValue } from "@/lib/installments";

export type LinkedAgreement = { id: string; name: string };

export type ContractItem = {
  id: string;
  name: string;
  startDate: Date;
  documentId: string | null;
  documentName: string | null;
  linkedAgreements: LinkedAgreement[];
};

export type DocRef = { id: string; name: string };

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 dark:border-darkline dark:bg-darkbg dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:focus:border-brand dark:focus:ring-brand/20";
const labelCls =
  "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400";

function ContractForm({
  initial,
  clientId,
  companyId,
  docs,
  onSubmitted,
}: {
  initial?: ContractItem;
  clientId: string;
  companyId: string;
  docs: DocRef[];
  onSubmitted: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [startDate, setStartDate] = useState<string>(
    initial ? toDateInputValue(initial.startDate) : toDateInputValue(new Date()),
  );
  const [documentId, setDocumentId] = useState<string>(initial?.documentId ?? "");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (initial) {
        await updateContract(initial.id, {
          name,
          startDate,
          documentId: documentId || undefined,
        });
      } else {
        await createContract({
          clientId,
          companyId,
          name,
          startDate,
          documentId: documentId || undefined,
        });
      }
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar contrato");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-600 dark:bg-red-900/20 dark:text-red-400">{error}</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={labelCls}>Nome do contrato</label>
          <input
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            placeholder="Ex: Contrato de Honorários 2025"
          />
        </div>
        <div>
          <label className={labelCls}>Data inicial</label>
          <input
            type="date"
            className={inputCls}
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            required
          />
        </div>
        <div>
          <label className={labelCls}>Documento associado (opcional)</label>
          <select
            className={inputCls}
            value={documentId}
            onChange={(e) => setDocumentId(e.target.value)}
          >
            <option value="">Nenhum</option>
            {docs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-500 dark:bg-darkbg dark:text-zinc-500">
        Os valores, entradas e parcelas vinculados a este contrato são gerenciados
        na aba <strong className="dark:text-zinc-400">Acordo Financeiro</strong> do cliente. Um mesmo contrato pode
        compor mais de um acordo.
      </p>

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={loading}
          className="flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-60"
        >
          {loading ? "Salvando…" : initial ? "Salvar alterações" : "Criar contrato"}
        </button>
      </div>
    </form>
  );
}

export function ContractsCrud({
  contracts: initialContracts,
  clientId,
  companyId,
  docs,
}: {
  contracts: ContractItem[];
  clientId: string;
  companyId: string;
  docs: DocRef[];
}) {
  const [contracts, setContracts] = useState<ContractItem[]>(initialContracts);
  const [openCreate, setOpenCreate] = useState(false);
  const [editing, setEditing] = useState<ContractItem | null>(null);
  const [deleting, setDeleting] = useState<ContractItem | null>(null);

  function handleCreated() {
    setOpenCreate(false);
    window.location.reload();
  }

  function handleUpdated() {
    setEditing(null);
    window.location.reload();
  }

  async function handleDelete() {
    if (!deleting) return;
    await deleteContract(deleting.id);
    setContracts((prev) => prev.filter((c) => c.id !== deleting.id));
    setDeleting(null);
    window.location.reload();
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-darkline dark:bg-darkpanel">
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 dark:border-darkline">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Contratos</h2>
          <p className="mt-0.5 text-sm text-slate-400 dark:text-zinc-500">
            {contracts.length} {contracts.length === 1 ? "contrato" : "contratos"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenCreate(true)}
          className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
        >
          <PlusIcon />
          <span className="hidden sm:inline">Novo contrato</span>
          <span className="sm:hidden">Novo</span>
        </button>
      </div>

      {contracts.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-200 m-5 py-14 text-center dark:border-darkline">
          <ContractEmptyIcon />
          <p className="text-sm font-medium text-slate-500 dark:text-zinc-400">Nenhum contrato cadastrado</p>
          <p className="text-xs text-slate-400 dark:text-zinc-500">
            Clique em &ldquo;Novo contrato&rdquo; para adicionar
          </p>
        </div>
      ) : (
        <>
          {/* ── Mobile: cards ── */}
          <div className="grid gap-4 p-5 sm:hidden">
            {contracts.map((contract) => (
              <ContractCard
                key={contract.id}
                contract={contract}
                onEdit={() => setEditing(contract)}
                onDelete={() => setDeleting(contract)}
              />
            ))}
          </div>

          {/* ── Desktop: table ── */}
          <div className="hidden sm:block">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 dark:border-darkline dark:bg-darkbg">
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
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-darkline">
                {contracts.map((contract) => (
                  <ContractRow
                    key={contract.id}
                    contract={contract}
                    onEdit={() => setEditing(contract)}
                    onDelete={() => setDeleting(contract)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <AppModal
        open={openCreate}
        onClose={() => setOpenCreate(false)}
        title="Novo contrato"
        size="2xl"
      >
        <ContractForm
          clientId={clientId}
          companyId={companyId}
          docs={docs}
          onSubmitted={handleCreated}
        />
      </AppModal>

      {editing && (
        <AppModal
          open={true}
          onClose={() => setEditing(null)}
          title="Editar contrato"
          size="2xl"
        >
          <ContractForm
            clientId={clientId}
            companyId={companyId}
            docs={docs}
            initial={editing}
            onSubmitted={handleUpdated}
          />
        </AppModal>
      )}

      <ConfirmDeleteModal
        open={!!deleting}
        description={
          deleting
            ? `Deseja realmente excluir o contrato "${deleting.name}"? Os acordos vinculados não serão removidos, mas perderão o vínculo com este contrato.`
            : ""
        }
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </section>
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

function ContractCard({
  contract,
  onEdit,
  onDelete,
}: {
  contract: ContractItem;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [downloadError, setDownloadError] = useState<string | null>(null);

  async function handleDocDownload() {
    if (!contract.documentId || !contract.documentName) return;
    setDownloadError(null);
    try {
      const res = await fetch(`/api/documents/download?id=${contract.documentId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Falha ao obter URL de download.");
      const a = document.createElement("a");
      a.href = data.url;
      a.download = contract.documentName;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : "Erro ao baixar documento");
    }
  }

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-darkline dark:bg-darkpanel">
      <div className="flex items-start justify-between gap-3 p-5 pb-4">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-900 dark:text-zinc-100">{contract.name}</p>
          <p className="mt-0.5 text-xs text-slate-400 dark:text-zinc-500">
            Desde {formatDate(contract.startDate)}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            onClick={onEdit}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-brand-50 hover:text-brand dark:text-zinc-500 dark:hover:bg-brand-500/10 dark:hover:text-brand-300"
            title="Editar"
          >
            <EditIcon />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-500 dark:text-zinc-500 dark:hover:bg-red-900/20 dark:hover:text-red-400"
            title="Excluir"
          >
            <TrashIcon />
          </button>
        </div>
      </div>

      <div className="border-t border-slate-100 px-5 py-3 dark:border-darkline">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500">
          Acordos vinculados
        </p>
        <AgreementBadges items={contract.linkedAgreements} />
      </div>

      {contract.documentId && contract.documentName && (
        <div className="flex flex-col gap-1 border-t border-slate-100 px-5 py-3 dark:border-darkline">
          <button
            type="button"
            onClick={handleDocDownload}
            className="flex items-center gap-2 text-left transition hover:opacity-70"
            title="Baixar documento"
          >
            <DocIcon />
            <span className="truncate text-xs font-medium text-brand underline decoration-brand/40 underline-offset-2">
              {contract.documentName}
            </span>
            <DownloadIcon />
          </button>
          {downloadError && <p className="text-xs text-red-500 dark:text-red-400">{downloadError}</p>}
        </div>
      )}
    </div>
  );
}

function ContractRow({
  contract,
  onEdit,
  onDelete,
}: {
  contract: ContractItem;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [downloadError, setDownloadError] = useState<string | null>(null);

  async function handleDocDownload() {
    if (!contract.documentId || !contract.documentName) return;
    setDownloadError(null);
    try {
      const res = await fetch(`/api/documents/download?id=${contract.documentId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Falha ao obter URL de download.");
      const a = document.createElement("a");
      a.href = data.url;
      a.download = contract.documentName;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : "Erro ao baixar documento");
    }
  }

  return (
    <tr className="group transition hover:bg-slate-50 dark:hover:bg-darkbg/60">
      <td className="px-6 py-3">
        <p className="font-semibold text-slate-900 dark:text-zinc-100">{contract.name}</p>
      </td>
      <td className="px-4 py-3 text-slate-600 dark:text-zinc-300">{formatDate(contract.startDate)}</td>
      <td className="px-4 py-3">
        {contract.documentId && contract.documentName ? (
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={handleDocDownload}
              className="flex items-center gap-1.5 text-left transition hover:opacity-70"
              title="Baixar documento"
            >
              <DocIcon />
              <span className="truncate max-w-[140px] text-xs font-medium text-brand underline decoration-brand/40 underline-offset-2">
                {contract.documentName}
              </span>
              <DownloadIcon />
            </button>
            {downloadError && <p className="text-xs text-red-500 dark:text-red-400">{downloadError}</p>}
          </div>
        ) : (
          <span className="text-slate-300 dark:text-zinc-600">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        <AgreementBadges items={contract.linkedAgreements} />
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={onEdit}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-brand-50 hover:text-brand dark:text-zinc-500 dark:hover:bg-brand-500/10 dark:hover:text-brand-300"
            title="Editar"
          >
            <EditIcon />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-500 dark:text-zinc-500 dark:hover:bg-red-900/20 dark:hover:text-red-400"
            title="Excluir"
          >
            <TrashIcon />
          </button>
        </div>
      </td>
    </tr>
  );
}

function PlusIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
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

function TrashIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
    </svg>
  );
}

function DocIcon() {
  return (
    <svg className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-zinc-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg className="h-3 w-3 shrink-0 text-slate-400 dark:text-zinc-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function ContractEmptyIcon() {
  return (
    <svg className="h-10 w-10 text-slate-200 dark:text-zinc-700" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </svg>
  );
}

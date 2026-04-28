"use client";

import { useState } from "react";
import { createContract, updateContract, deleteContract } from "@/app/actions/contracts";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";

export type ContractInstallmentItem = {
  id: string;
  sequence: number;
  dueDate: Date;
  amount: number;
};

export type ContractItem = {
  id: string;
  name: string;
  startDate: Date;
  totalValue: number;
  downPayment: number;
  installmentsCount: number;
  documentId: string | null;
  documentName: string | null;
  installments: ContractInstallmentItem[];
};

type DocRef = { id: string; name: string };

function formatCurrency(val: number): string {
  return val.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatDate(d: Date): string {
  return new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function toDateInputValue(d: Date): string {
  const dt = new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

function generateInstallments(
  totalValue: number,
  downPayment: number,
  count: number,
  firstDate: Date
): { sequence: number; dueDate: Date; amount: number }[] {
  if (count <= 0) return [];
  const remaining = totalValue - downPayment;
  const perInstallment = remaining > 0 ? Math.round((remaining / count) * 100) / 100 : 0;
  return Array.from({ length: count }, (_, i) => ({
    sequence: i + 1,
    dueDate: addMonths(firstDate, i),
    amount: i === count - 1 ? Math.round((remaining - perInstallment * (count - 1)) * 100) / 100 : perInstallment,
  }));
}

const inputCls = "mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/10";
const labelCls = "block text-xs font-semibold uppercase tracking-wide text-slate-500";

type InstallmentDraft = { sequence: number; dueDate: string; amount: number };

function ContractForm({
  clientId,
  companyId,
  docs,
  initial,
  onSubmitted,
}: {
  clientId: string;
  companyId: string;
  docs: DocRef[];
  initial?: ContractItem;
  onSubmitted: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [startDate, setStartDate] = useState(initial ? toDateInputValue(initial.startDate) : "");
  const [totalValue, setTotalValue] = useState(initial ? String(initial.totalValue) : "");
  const [downPayment, setDownPayment] = useState(initial ? String(initial.downPayment) : "0");
  const [installmentsCount, setInstallmentsCount] = useState(initial ? String(initial.installmentsCount) : "1");
  const [firstDate, setFirstDate] = useState(
    initial?.installments[0] ? toDateInputValue(initial.installments[0].dueDate) : ""
  );
  const [documentId, setDocumentId] = useState(initial?.documentId ?? "");
  const [installments, setInstallments] = useState<InstallmentDraft[]>(
    initial?.installments.map((i) => ({ sequence: i.sequence, dueDate: toDateInputValue(i.dueDate), amount: i.amount })) ?? []
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function regenerate() {
    const total = parseFloat(totalValue) || 0;
    const down = parseFloat(downPayment) || 0;
    const count = parseInt(installmentsCount) || 0;
    if (!firstDate || count <= 0) return;
    const generated = generateInstallments(total, down, count, new Date(firstDate + "T12:00:00"));
    setInstallments(generated.map((g) => ({ sequence: g.sequence, dueDate: toDateInputValue(g.dueDate), amount: g.amount })));
  }

  function updateInstallment(idx: number, field: "dueDate" | "amount", value: string) {
    setInstallments((prev) => prev.map((inst, i) => i === idx ? { ...inst, [field]: field === "amount" ? parseFloat(value) || 0 : value } : inst));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const total = parseFloat(totalValue) || 0;
      const down = parseFloat(downPayment) || 0;
      const count = parseInt(installmentsCount) || 0;

      let finalInstallments = installments;
      if (count > 0 && installments.length !== count) {
        if (!firstDate) {
          setLoading(false);
          setError("Informe a data da 1ª parcela para gerar o parcelamento automaticamente.");
          return;
        }
        const generated = generateInstallments(total, down, count, new Date(firstDate + "T12:00:00"));
        const drafts = generated.map((g) => ({
          sequence: g.sequence,
          dueDate: toDateInputValue(g.dueDate),
          amount: g.amount,
        }));
        setInstallments(drafts);
        finalInstallments = drafts;
      }

      const payload = {
        clientId,
        companyId,
        name,
        startDate,
        totalValue: total,
        downPayment: down,
        installmentsCount: count,
        documentId: documentId || undefined,
        installments: finalInstallments,
      };
      if (initial) {
        await updateContract(initial.id, payload);
      } else {
        await createContract(payload);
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
      {error && <p className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-600">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={labelCls}>Nome do contrato</label>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required placeholder="Ex: Contrato de Honorários 2025" />
        </div>
        <div>
          <label className={labelCls}>Data inicial</label>
          <input type="date" className={inputCls} value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
        </div>
        <div>
          <label className={labelCls}>Documento associado (opcional)</label>
          <select className={inputCls} value={documentId} onChange={(e) => setDocumentId(e.target.value)}>
            <option value="">Nenhum</option>
            {docs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
      </div>

      <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
        <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">Dados financeiros</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className={labelCls}>Valor total (R$)</label>
            <input type="number" min="0" step="0.01" className={inputCls} value={totalValue} onChange={(e) => setTotalValue(e.target.value)} required placeholder="0,00" />
          </div>
          <div>
            <label className={labelCls}>Valor de entrada (R$)</label>
            <input type="number" min="0" step="0.01" className={inputCls} value={downPayment} onChange={(e) => setDownPayment(e.target.value)} placeholder="0,00" />
          </div>
          <div>
            <label className={labelCls}>Nº de parcelas</label>
            <input type="number" min="0" max="360" step="1" className={inputCls} value={installmentsCount} onChange={(e) => setInstallmentsCount(e.target.value)} />
          </div>
        </div>

        {parseInt(installmentsCount) > 0 && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Data da 1ª parcela</label>
              <input type="date" className={inputCls} value={firstDate} onChange={(e) => setFirstDate(e.target.value)} />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={regenerate}
                className="mt-1 flex items-center gap-2 rounded-xl border border-brand/30 bg-brand-50 px-4 py-2.5 text-xs font-semibold text-brand transition hover:bg-brand-100"
              >
                <RefreshIcon />
                Gerar parcelas
              </button>
            </div>
          </div>
        )}
      </div>

      {installments.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-700">Parcelas geradas (editáveis)</p>
          <div className="overflow-hidden rounded-xl border border-slate-300">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-300 bg-slate-100">
                <tr>
                  <th className="px-3 py-2.5 text-left text-sm font-bold text-slate-700">#</th>
                  <th className="px-3 py-2.5 text-left text-sm font-bold text-slate-700">Vencimento</th>
                  <th className="px-3 py-2.5 text-left text-sm font-bold text-slate-700">Valor (R$)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {installments.map((inst, idx) => (
                  <tr key={inst.sequence} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 text-sm font-semibold text-slate-700">{inst.sequence}</td>
                    <td className="px-3 py-2.5">
                      <input
                        type="date"
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-900 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand/20"
                        value={inst.dueDate}
                        onChange={(e) => updateInstallment(idx, "dueDate", e.target.value)}
                        required
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-900 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand/20"
                        value={inst.amount}
                        onChange={(e) => updateInstallment(idx, "amount", e.target.value)}
                        required
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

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
    // O contador de contratos no card "Contratos" do layout do cliente é
    // calculado no servidor; recarrega para mantê-lo em sincronia.
    window.location.reload();
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Contratos</h2>
          <p className="mt-0.5 text-sm text-slate-400">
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
        <div className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-200 m-5 py-14 text-center">
          <ContractEmptyIcon />
          <p className="text-sm font-medium text-slate-500">Nenhum contrato cadastrado</p>
          <p className="text-xs text-slate-400">Clique em &ldquo;Novo contrato&rdquo; para adicionar</p>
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
              <thead className="border-b border-slate-100 bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Contrato</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Início</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Total</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Entrada</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">Parcelas</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Documento</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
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

      <AppModal open={openCreate} onClose={() => setOpenCreate(false)} title="Novo contrato" size="2xl">
        <ContractForm
          clientId={clientId}
          companyId={companyId}
          docs={docs}
          onSubmitted={handleCreated}
        />
      </AppModal>

      {editing && (
        <AppModal open={true} onClose={() => setEditing(null)} title="Editar contrato" size="2xl">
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
        description={deleting ? `Deseja realmente excluir o contrato "${deleting.name}"? Todas as parcelas serão removidas.` : ""}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </section>
  );
}

function ContractCard({ contract, onEdit, onDelete }: { contract: ContractItem; onEdit: () => void; onDelete: () => void }) {
  const [expanded, setExpanded] = useState(false);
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
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 p-5 pb-4">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-900">{contract.name}</p>
          <p className="mt-0.5 text-xs text-slate-400">Desde {formatDate(contract.startDate)}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            onClick={onEdit}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-brand-50 hover:text-brand"
            title="Editar"
          >
            <EditIcon />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-500"
            title="Excluir"
          >
            <TrashIcon />
          </button>
        </div>
      </div>

      {/* Financial summary */}
      <div className="grid grid-cols-3 gap-px border-t border-slate-100 bg-slate-100">
        <div className="bg-white px-4 py-3 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Total</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-800">{formatCurrency(contract.totalValue)}</p>
        </div>
        <div className="bg-white px-4 py-3 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Entrada</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-800">{formatCurrency(contract.downPayment)}</p>
        </div>
        <div className="bg-white px-4 py-3 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Parcelas</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-800">{contract.installmentsCount}×</p>
        </div>
      </div>

      {/* Document download link */}
      {contract.documentId && contract.documentName && (
        <div className="flex flex-col gap-1 border-t border-slate-100 px-5 py-3">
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
          {downloadError && <p className="text-xs text-red-500">{downloadError}</p>}
        </div>
      )}

      {/* Installments toggle */}
      {contract.installments.length > 0 && (
        <div className="border-t border-slate-100">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex w-full items-center justify-between px-5 py-3 text-xs font-semibold text-slate-500 transition hover:text-brand"
          >
            <span>Ver {contract.installments.length} parcela{contract.installments.length !== 1 ? "s" : ""}</span>
            <ChevronIcon className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
          </button>
          {expanded && (
            <div className="border-t border-slate-100">
              {contract.installments.map((inst) => (
                <div key={inst.id} className="flex items-center justify-between px-5 py-2.5 text-sm odd:bg-slate-50/60">
                  <span className="text-xs text-slate-500">Parcela {inst.sequence} — {formatDate(inst.dueDate)}</span>
                  <span className="text-xs font-semibold text-slate-700">{formatCurrency(inst.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ContractRow({ contract, onEdit, onDelete }: { contract: ContractItem; onEdit: () => void; onDelete: () => void }) {
  const [expanded, setExpanded] = useState(false);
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
    <>
      <tr className="group transition hover:bg-slate-50">
        <td className="px-6 py-3">
          <p className="font-semibold text-slate-900">{contract.name}</p>
          {contract.installments.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-0.5 flex items-center gap-1 text-xs text-slate-400 transition hover:text-brand"
            >
              <ChevronIcon className={`h-3 w-3 transition-transform ${expanded ? "rotate-180" : ""}`} />
              {contract.installments.length} parcela{contract.installments.length !== 1 ? "s" : ""}
            </button>
          )}
        </td>
        <td className="px-4 py-3 text-slate-600">{formatDate(contract.startDate)}</td>
        <td className="px-4 py-3 text-right font-semibold text-slate-800">{formatCurrency(contract.totalValue)}</td>
        <td className="px-4 py-3 text-right text-slate-600">{formatCurrency(contract.downPayment)}</td>
        <td className="px-4 py-3 text-center text-slate-600">{contract.installmentsCount}×</td>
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
              {downloadError && <p className="text-xs text-red-500">{downloadError}</p>}
            </div>
          ) : (
            <span className="text-slate-300">—</span>
          )}
        </td>
        <td className="px-4 py-3">
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={onEdit}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-brand-50 hover:text-brand"
              title="Editar"
            >
              <EditIcon />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-500"
              title="Excluir"
            >
              <TrashIcon />
            </button>
          </div>
        </td>
      </tr>
      {expanded && contract.installments.length > 0 && (
        <tr>
          <td colSpan={7} className="bg-slate-50 px-6 pb-3 pt-0">
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 bg-white">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold text-slate-500">#</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-500">Vencimento</th>
                    <th className="px-3 py-2 text-right font-semibold text-slate-500">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {contract.installments.map((inst) => (
                    <tr key={inst.id} className="odd:bg-slate-50/60">
                      <td className="px-3 py-2 text-slate-500">{inst.sequence}</td>
                      <td className="px-3 py-2 text-slate-600">{formatDate(inst.dueDate)}</td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-700">{formatCurrency(inst.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function PlusIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>;
}

function EditIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" /></svg>;
}

function TrashIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" /></svg>;
}

function DocIcon() {
  return <svg className="h-3.5 w-3.5 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>;
}

function DownloadIcon() {
  return <svg className="h-3 w-3 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>;
}

function RefreshIcon() {
  return <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M23 4v6h-6" /><path d="M1 20v-6h6" /><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" /></svg>;
}

function ChevronIcon({ className }: { className?: string }) {
  return <svg className={className ?? "h-4 w-4"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>;
}

function ContractEmptyIcon() {
  return <svg className="h-10 w-10 text-slate-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /><polyline points="10 9 9 9 8 9" /></svg>;
}

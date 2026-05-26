"use client";

import { useState, type FormEvent } from "react";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import {
  createAgreement,
  updateAgreement,
  deleteAgreement,
} from "@/app/actions/agreements";
import {
  formatCurrency,
  formatDate,
  generateInstallments,
  toDateInputValue,
} from "@/lib/installments";

export type AgreementInstallmentItem = {
  id?: string;
  sequence: number;
  dueDate: Date;
  amount: number;
};

export type LinkedContract = { id: string; name: string };

export type AgreementItem = {
  id: string;
  name: string;
  startDate: Date;
  totalValue: number;
  downPayment: number;
  installmentsCount: number;
  installments: AgreementInstallmentItem[];
  linkedContracts: LinkedContract[];
};

export type ContractRef = { id: string; name: string };

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 dark:border-darkline dark:bg-darkbg dark:text-zinc-100 dark:placeholder:text-zinc-600";
const labelCls =
  "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400";

type FormInst = { sequence: number; dueDate: string; amount: string };

function AgreementForm({
  initial,
  clientId,
  companyId,
  contracts,
  onSubmitted,
}: {
  initial?: AgreementItem;
  clientId: string;
  companyId: string;
  contracts: ContractRef[];
  onSubmitted: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [startDate, setStartDate] = useState<string>(
    initial ? toDateInputValue(initial.startDate) : toDateInputValue(new Date()),
  );
  const [totalValue, setTotalValue] = useState<string>(
    initial ? String(initial.totalValue) : "",
  );
  const [downPayment, setDownPayment] = useState<string>(
    initial ? String(initial.downPayment) : "0",
  );
  const [installmentsCount, setInstallmentsCount] = useState<string>(
    initial ? String(initial.installmentsCount) : "0",
  );
  const [firstDate, setFirstDate] = useState<string>(
    initial && initial.installments[0]
      ? toDateInputValue(initial.installments[0].dueDate)
      : toDateInputValue(new Date()),
  );
  const [installments, setInstallments] = useState<FormInst[]>(
    initial?.installments.map((i) => ({
      sequence: i.sequence,
      dueDate: toDateInputValue(i.dueDate),
      amount: String(i.amount),
    })) ?? [],
  );
  const [contractIds, setContractIds] = useState<string[]>(
    initial?.linkedContracts.map((c) => c.id) ?? [],
  );
  const [contractSearch, setContractSearch] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredContracts = contracts.filter((c) =>
    c.name.toLowerCase().includes(contractSearch.trim().toLowerCase()),
  );
  const allFilteredSelected =
    filteredContracts.length > 0 &&
    filteredContracts.every((c) => contractIds.includes(c.id));

  function toggleAllFiltered() {
    if (allFilteredSelected) {
      const ids = new Set(filteredContracts.map((c) => c.id));
      setContractIds((prev) => prev.filter((id) => !ids.has(id)));
    } else {
      setContractIds((prev) => {
        const next = new Set(prev);
        filteredContracts.forEach((c) => next.add(c.id));
        return Array.from(next);
      });
    }
  }

  function regenerate() {
    const tv = parseFloat(totalValue) || 0;
    const dp = parseFloat(downPayment) || 0;
    const count = parseInt(installmentsCount) || 0;
    if (count <= 0) {
      setInstallments([]);
      return;
    }
    const generated = generateInstallments(
      tv,
      dp,
      count,
      firstDate ? new Date(`${firstDate}T00:00:00`) : new Date(),
    );
    setInstallments(
      generated.map((g) => ({
        sequence: g.sequence,
        dueDate: toDateInputValue(g.dueDate),
        amount: String(g.amount),
      })),
    );
  }

  function updateInstallment(idx: number, key: "dueDate" | "amount", val: string) {
    setInstallments((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, [key]: val } : p)),
    );
  }

  function toggleContract(id: string) {
    setContractIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const payload = {
        name,
        startDate,
        totalValue: parseFloat(totalValue) || 0,
        downPayment: parseFloat(downPayment) || 0,
        installmentsCount: parseInt(installmentsCount) || 0,
        contractIds,
        installments: installments.map((i) => ({
          sequence: i.sequence,
          dueDate: i.dueDate,
          amount: parseFloat(i.amount) || 0,
        })),
      };

      if (initial) {
        await updateAgreement(initial.id, payload);
      } else {
        await createAgreement({ ...payload, clientId, companyId });
      }
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar acordo");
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
          <label className={labelCls}>Nome do acordo</label>
          <input
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            placeholder="Ex: Acordo Honorários 2025"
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
      </div>

      <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-darkline dark:bg-darkbg">
        <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-zinc-500">
          Dados financeiros
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className={labelCls}>Valor total (R$)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              className={inputCls}
              value={totalValue}
              onChange={(e) => setTotalValue(e.target.value)}
              required
              placeholder="0,00"
            />
          </div>
          <div>
            <label className={labelCls}>Valor de entrada (R$)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              className={inputCls}
              value={downPayment}
              onChange={(e) => setDownPayment(e.target.value)}
              placeholder="0,00"
            />
          </div>
          <div>
            <label className={labelCls}>Nº de parcelas</label>
            <input
              type="number"
              min="0"
              max="360"
              step="1"
              className={inputCls}
              value={installmentsCount}
              onChange={(e) => setInstallmentsCount(e.target.value)}
            />
          </div>
        </div>

        {parseInt(installmentsCount) > 0 && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Data da 1ª parcela</label>
              <input
                type="date"
                className={inputCls}
                value={firstDate}
                onChange={(e) => setFirstDate(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={regenerate}
                className="mt-1 flex items-center gap-2 rounded-xl border border-brand/30 bg-brand-50 px-4 py-2.5 text-xs font-semibold text-brand transition hover:bg-brand-100 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300 dark:hover:bg-brand-500/20"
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
          <p className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-700 dark:text-zinc-200">
            Parcelas geradas (editáveis)
          </p>
          <div className="overflow-hidden rounded-xl border border-slate-300 dark:border-darkline">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-300 bg-slate-100 dark:border-darkline dark:bg-darkbg">
                <tr>
                  <th className="px-3 py-2.5 text-left text-sm font-bold text-slate-700 dark:text-zinc-300">#</th>
                  <th className="px-3 py-2.5 text-left text-sm font-bold text-slate-700 dark:text-zinc-300">
                    Vencimento
                  </th>
                  <th className="px-3 py-2.5 text-left text-sm font-bold text-slate-700 dark:text-zinc-300">
                    Valor (R$)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-darkline">
                {installments.map((inst, idx) => (
                  <tr key={inst.sequence} className="hover:bg-slate-50 dark:hover:bg-darkbg/60">
                    <td className="px-3 py-2.5 text-sm font-semibold text-slate-700 dark:text-zinc-300">
                      {inst.sequence}
                    </td>
                    <td className="px-3 py-2.5">
                      <input
                        type="date"
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-900 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand/20 dark:border-darkline dark:bg-darkbg dark:text-zinc-100"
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
                        className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-900 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand/20 dark:border-darkline dark:bg-darkbg dark:text-zinc-100"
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

      <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-darkline dark:bg-darkbg">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-zinc-500">
            Contratos vinculados
          </p>
          <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
            {contractIds.length} selecionado{contractIds.length === 1 ? "" : "s"}
          </span>
        </div>

        {contracts.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Nenhum contrato disponível para este cliente. Cadastre contratos primeiro
            na aba <strong>Contratos</strong>.
          </p>
        ) : (
          <>
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2}
                  stroke="currentColor"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-zinc-500"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m21 21-4.34-4.34m0 0A7.5 7.5 0 1 0 6.04 6.04a7.5 7.5 0 0 0 10.62 10.62Z"
                  />
                </svg>
                <input
                  type="search"
                  value={contractSearch}
                  onChange={(e) => setContractSearch(e.target.value)}
                  placeholder="Buscar contrato pelo nome…"
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-700 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 dark:border-darkline dark:bg-darkpanel dark:text-zinc-200 dark:placeholder:text-zinc-600"
                />
              </div>
              {filteredContracts.length > 0 && (
                <button
                  type="button"
                  onClick={toggleAllFiltered}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-brand/40 hover:text-brand dark:border-darkline dark:bg-darkpanel dark:text-zinc-300 dark:hover:border-brand/40 dark:hover:text-brand-300"
                >
                  {allFilteredSelected ? "Limpar visíveis" : "Selecionar visíveis"}
                </button>
              )}
            </div>

            {filteredContracts.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 bg-white px-3 py-4 text-center text-xs text-slate-500 dark:border-darkline dark:bg-darkpanel dark:text-zinc-500">
                Nenhum contrato encontrado para &ldquo;{contractSearch}&rdquo;.
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white dark:border-darkline dark:bg-darkpanel">
                <ul className="divide-y divide-slate-100 dark:divide-darkline">
                  {filteredContracts.map((c) => {
                    const checked = contractIds.includes(c.id);
                    return (
                      <li key={c.id}>
                        <label
                          className={`flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm transition ${
                            checked
                              ? "bg-brand-50 text-slate-900 dark:bg-brand-500/10 dark:text-zinc-100"
                              : "text-slate-700 hover:bg-slate-50 dark:text-zinc-300 dark:hover:bg-darkbg/60"
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-brand"
                            checked={checked}
                            onChange={() => toggleContract(c.id)}
                          />
                          <span className="flex-1 truncate">{c.name}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={loading}
          className="flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-60"
        >
          {loading ? "Salvando…" : initial ? "Salvar alterações" : "Criar acordo"}
        </button>
      </div>
    </form>
  );
}

export function AgreementsCrud({
  agreements: initialAgreements,
  clientId,
  companyId,
  contracts,
}: {
  agreements: AgreementItem[];
  clientId: string;
  companyId: string;
  contracts: ContractRef[];
}) {
  const [agreements, setAgreements] = useState<AgreementItem[]>(initialAgreements);
  const [openCreate, setOpenCreate] = useState(false);
  const [editing, setEditing] = useState<AgreementItem | null>(null);
  const [deleting, setDeleting] = useState<AgreementItem | null>(null);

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
    await deleteAgreement(deleting.id);
    setAgreements((prev) => prev.filter((a) => a.id !== deleting.id));
    setDeleting(null);
    window.location.reload();
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-darkline dark:bg-darkpanel">
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 dark:border-darkline">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Acordos financeiros</h2>
          <p className="mt-0.5 text-sm text-slate-400 dark:text-zinc-500">
            {agreements.length} {agreements.length === 1 ? "acordo" : "acordos"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenCreate(true)}
          className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
        >
          <PlusIcon />
          <span className="hidden sm:inline">Novo acordo</span>
          <span className="sm:hidden">Novo</span>
        </button>
      </div>

      {agreements.length === 0 ? (
        <div className="m-5 flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-200 py-14 text-center dark:border-darkline">
          <AgreementEmptyIcon />
          <p className="text-sm font-medium text-slate-500 dark:text-zinc-400">Nenhum acordo cadastrado</p>
          <p className="text-xs text-slate-400 dark:text-zinc-500">
            Clique em &ldquo;Novo acordo&rdquo; para adicionar
          </p>
        </div>
      ) : (
        <>
          {/* Mobile: cards */}
          <div className="grid gap-4 p-5 sm:hidden">
            {agreements.map((agreement) => (
              <AgreementCard
                key={agreement.id}
                agreement={agreement}
                onEdit={() => setEditing(agreement)}
                onDelete={() => setDeleting(agreement)}
              />
            ))}
          </div>

          {/* Desktop: table */}
          <div className="hidden sm:block">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 dark:border-darkline dark:bg-darkbg">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                    Acordo
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                    Início
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                    Total
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                    Entrada
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                    Parcelas
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                    Contratos
                  </th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-darkline">
                {agreements.map((agreement) => (
                  <AgreementRow
                    key={agreement.id}
                    agreement={agreement}
                    onEdit={() => setEditing(agreement)}
                    onDelete={() => setDeleting(agreement)}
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
        title="Novo acordo financeiro"
        size="2xl"
      >
        <AgreementForm
          clientId={clientId}
          companyId={companyId}
          contracts={contracts}
          onSubmitted={handleCreated}
        />
      </AppModal>

      {editing && (
        <AppModal
          open={true}
          onClose={() => setEditing(null)}
          title="Editar acordo financeiro"
          size="2xl"
        >
          <AgreementForm
            clientId={clientId}
            companyId={companyId}
            contracts={contracts}
            initial={editing}
            onSubmitted={handleUpdated}
          />
        </AppModal>
      )}

      <ConfirmDeleteModal
        open={!!deleting}
        description={
          deleting
            ? `Deseja realmente excluir o acordo "${deleting.name}"? Todas as parcelas e vínculos com contratos serão removidos.`
            : ""
        }
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </section>
  );
}

function ContractBadges({ items }: { items: LinkedContract[] }) {
  if (items.length === 0) return <span className="text-slate-300 dark:text-zinc-600">—</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((c) => (
        <span
          key={c.id}
          className="inline-flex max-w-[200px] items-center gap-1 truncate rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
          title={c.name}
        >
          <span className="truncate">{c.name}</span>
        </span>
      ))}
    </div>
  );
}

function AgreementCard({
  agreement,
  onEdit,
  onDelete,
}: {
  agreement: AgreementItem;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-darkline dark:bg-darkpanel">
      <div className="flex items-start justify-between gap-3 p-5 pb-4">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-900 dark:text-zinc-100">{agreement.name}</p>
          <p className="mt-0.5 text-xs text-slate-400 dark:text-zinc-500">
            Desde {formatDate(agreement.startDate)}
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

      <div className="grid grid-cols-3 gap-px border-t border-slate-100 bg-slate-100 dark:border-darkline dark:bg-darkline">
        <div className="bg-white px-4 py-3 text-center dark:bg-darkpanel">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500">Total</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-800 dark:text-zinc-100">
            {formatCurrency(agreement.totalValue)}
          </p>
        </div>
        <div className="bg-white px-4 py-3 text-center dark:bg-darkpanel">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500">Entrada</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-800 dark:text-zinc-100">
            {formatCurrency(agreement.downPayment)}
          </p>
        </div>
        <div className="bg-white px-4 py-3 text-center dark:bg-darkpanel">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500">Parcelas</p>
          <p className="mt-0.5 text-sm font-semibold text-slate-800 dark:text-zinc-100">
            {agreement.installmentsCount}×
          </p>
        </div>
      </div>

      <div className="border-t border-slate-100 px-5 py-3 dark:border-darkline">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500">
          Contratos vinculados
        </p>
        <ContractBadges items={agreement.linkedContracts} />
      </div>

      {agreement.installments.length > 0 && (
        <div className="border-t border-slate-100 dark:border-darkline">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex w-full items-center justify-between px-5 py-3 text-xs font-semibold text-slate-500 transition hover:text-brand dark:text-zinc-400 dark:hover:text-brand-300"
          >
            <span>
              Ver {agreement.installments.length} parcela
              {agreement.installments.length !== 1 ? "s" : ""}
            </span>
            <ChevronIcon className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
          </button>
          {expanded && (
            <div className="border-t border-slate-100 dark:border-darkline">
              {agreement.installments.map((inst) => (
                <div
                  key={inst.id ?? inst.sequence}
                  className="flex items-center justify-between px-5 py-2.5 text-sm odd:bg-slate-50/60 dark:odd:bg-darkbg/40"
                >
                  <span className="text-xs text-slate-500 dark:text-zinc-400">
                    Parcela {inst.sequence} — {formatDate(inst.dueDate)}
                  </span>
                  <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                    {formatCurrency(inst.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AgreementRow({
  agreement,
  onEdit,
  onDelete,
}: {
  agreement: AgreementItem;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      <tr className="group transition hover:bg-slate-50 dark:hover:bg-darkbg/60">
        <td className="px-6 py-3">
          <p className="font-semibold text-slate-900 dark:text-zinc-100">{agreement.name}</p>
          {agreement.installments.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-0.5 flex items-center gap-1 text-xs text-slate-400 transition hover:text-brand dark:text-zinc-500 dark:hover:text-brand-300"
            >
              <ChevronIcon className={`h-3 w-3 transition-transform ${expanded ? "rotate-180" : ""}`} />
              {agreement.installments.length} parcela
              {agreement.installments.length !== 1 ? "s" : ""}
            </button>
          )}
        </td>
        <td className="px-4 py-3 text-slate-600 dark:text-zinc-300">{formatDate(agreement.startDate)}</td>
        <td className="px-4 py-3 text-right font-semibold text-slate-800 dark:text-zinc-100">
          {formatCurrency(agreement.totalValue)}
        </td>
        <td className="px-4 py-3 text-right text-slate-600 dark:text-zinc-300">
          {formatCurrency(agreement.downPayment)}
        </td>
        <td className="px-4 py-3 text-center text-slate-600 dark:text-zinc-300">
          {agreement.installmentsCount}×
        </td>
        <td className="px-4 py-3">
          <ContractBadges items={agreement.linkedContracts} />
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
      {expanded && agreement.installments.length > 0 && (
        <tr>
          <td colSpan={7} className="bg-slate-50 px-6 pb-3 pt-0 dark:bg-darkbg/60">
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-darkline">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 bg-white dark:border-darkline dark:bg-darkpanel">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold text-slate-500 dark:text-zinc-400">#</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-500 dark:text-zinc-400">
                      Vencimento
                    </th>
                    <th className="px-3 py-2 text-right font-semibold text-slate-500 dark:text-zinc-400">
                      Valor
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-darkline">
                  {agreement.installments.map((inst) => (
                    <tr key={inst.id ?? inst.sequence} className="odd:bg-slate-50/60 dark:odd:bg-darkbg/40">
                      <td className="px-3 py-2 text-slate-500 dark:text-zinc-400">{inst.sequence}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-zinc-300">{formatDate(inst.dueDate)}</td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-700 dark:text-zinc-200">
                        {formatCurrency(inst.amount)}
                      </td>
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

function RefreshIcon() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M23 4v6h-6" />
      <path d="M1 20v-6h6" />
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
    </svg>
  );
}

function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg className={className ?? "h-4 w-4"} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function AgreementEmptyIcon() {
  return (
    <svg className="h-10 w-10 text-slate-200 dark:text-zinc-700" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 6v12m4-9H9.5a2.5 2.5 0 0 0 0 5h5a2.5 2.5 0 0 1 0 5H7" />
    </svg>
  );
}

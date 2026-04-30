"use client";

import { useState } from "react";
import { formatCurrency, formatDate } from "@/lib/installments";

type AgreementInstallment = {
  id?: string;
  sequence: number;
  dueDate: Date;
  amount: number;
};

type LinkedContract = { id: string; name: string };

type AgreementItem = {
  id: string;
  name: string;
  startDate: Date;
  totalValue: number;
  downPayment: number;
  installmentsCount: number;
  installments: AgreementInstallment[];
  linkedContracts: LinkedContract[];
};

/**
 * Lista de acordos financeiros em modo somente-leitura para o portal do
 * cliente. Cada acordo pode ser expandido para ver as parcelas.
 */
export function AgreementsView({ agreements }: { agreements: AgreementItem[] }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="border-b border-slate-100 px-6 py-5 dark:border-zinc-800">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Acordos financeiros
        </h2>
        <p className="mt-0.5 text-sm text-slate-400 dark:text-zinc-500">
          {agreements.length} {agreements.length === 1 ? "acordo" : "acordos"}
        </p>
      </div>

      {agreements.length === 0 ? (
        <div className="m-5 flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-200 py-14 text-center dark:border-zinc-700">
          <EmptyIcon />
          <p className="text-sm font-medium text-slate-500 dark:text-zinc-400">
            Nenhum acordo cadastrado
          </p>
          <p className="text-xs text-slate-400 dark:text-zinc-500">
            Os acordos firmados com o escritório aparecerão aqui.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-zinc-800">
          {agreements.map((a) => (
            <AgreementRow key={a.id} agreement={a} />
          ))}
        </div>
      )}
    </section>
  );
}

function AgreementRow({ agreement }: { agreement: AgreementItem }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="px-5 py-4 sm:px-6">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-start justify-between gap-3 text-left"
        aria-expanded={expanded}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-900 dark:text-zinc-100">
            {agreement.name}
          </p>
          <p className="mt-0.5 text-xs text-slate-400 dark:text-zinc-500">
            Desde {formatDate(agreement.startDate)}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-zinc-300">
            <span>
              <strong className="text-slate-900 dark:text-white">Total:</strong>{" "}
              {formatCurrency(agreement.totalValue)}
            </span>
            <span>
              <strong className="text-slate-900 dark:text-white">Entrada:</strong>{" "}
              {formatCurrency(agreement.downPayment)}
            </span>
            <span>
              <strong className="text-slate-900 dark:text-white">Parcelas:</strong>{" "}
              {agreement.installmentsCount}
            </span>
          </div>
          {agreement.linkedContracts.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {agreement.linkedContracts.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex max-w-[200px] items-center gap-1 truncate rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                  title={c.name}
                >
                  <span className="truncate">{c.name}</span>
                </span>
              ))}
            </div>
          )}
        </div>
        <ChevronIcon
          className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform dark:text-zinc-500 ${
            expanded ? "rotate-180" : ""
          }`}
        />
      </button>

      {expanded && agreement.installments.length > 0 && (
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 dark:border-zinc-700">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left dark:border-zinc-700 dark:bg-zinc-800/50">
                <th className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-zinc-400">
                  Parcela
                </th>
                <th className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-zinc-400">
                  Vencimento
                </th>
                <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-zinc-400">
                  Valor
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {agreement.installments.map((inst) => (
                <tr
                  key={inst.id ?? inst.sequence}
                  className="hover:bg-slate-50 dark:hover:bg-zinc-800/40"
                >
                  <td className="px-3 py-2 font-semibold text-slate-700 dark:text-zinc-200">
                    {inst.sequence}
                  </td>
                  <td className="px-3 py-2 text-slate-600 dark:text-zinc-300">
                    {formatDate(inst.dueDate)}
                  </td>
                  <td className="px-3 py-2 text-right font-medium text-slate-900 dark:text-zinc-100">
                    {formatCurrency(inst.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ChevronIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="6 9 12 15 18 9" />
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
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 6v12m4-9H9.5a2.5 2.5 0 0 0 0 5h5a2.5 2.5 0 0 1 0 5H7" />
    </svg>
  );
}

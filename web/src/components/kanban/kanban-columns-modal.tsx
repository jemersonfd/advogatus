"use client";

import { useState, useTransition, useEffect } from "react";
import { saveKanbanColumnsAction } from "@/app/actions/kanban-columns";
import { DEFAULT_COLUMNS, TaskStatus, ColumnSetting } from "@/components/kanban/kanban-board";

type LocalCol = {
  status: TaskStatus;
  defaultLabel: string;
  color: string;
  label: string;
  hidden: boolean;
};

function buildLocal(columnSettings: ColumnSetting[]): LocalCol[] {
  return DEFAULT_COLUMNS.map((col) => {
    const s = columnSettings.find((x) => x.status === col.key);
    return {
      status: col.key,
      defaultLabel: col.label,
      color: col.color,
      label: s?.label || col.label,
      hidden: s?.hidden ?? false,
    };
  });
}

export function KanbanColumnsModal({
  open,
  onClose,
  companyId,
  columnSettings,
  taskCounts,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  companyId: string;
  columnSettings: ColumnSetting[];
  taskCounts: Record<string, number>;
  onSaved: () => void;
}) {
  const [cols, setCols] = useState<LocalCol[]>(() => buildLocal(columnSettings));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (open) {
      setCols(buildLocal(columnSettings));
      setError(null);
    }
  }, [open, companyId]);

  if (!open) return null;

  const visibleCount = cols.filter((c) => !c.hidden).length;

  function updateLabel(status: TaskStatus, label: string) {
    setCols((prev) => prev.map((c) => (c.status === status ? { ...c, label } : c)));
  }

  function toggleHidden(status: TaskStatus) {
    setCols((prev) => prev.map((c) => (c.status === status ? { ...c, hidden: !c.hidden } : c)));
  }

  function handleSave() {
    setError(null);
    if (visibleCount < 2) {
      setError("É necessário manter pelo menos 2 colunas visíveis.");
      return;
    }
    startTransition(async () => {
      const result = await saveKanbanColumnsAction(
        companyId,
        cols.map((c) => ({ status: c.status, label: c.label.trim() || c.defaultLabel, hidden: c.hidden }))
      );
      if (result.error) {
        setError(result.error);
      } else {
        onSaved();
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/30 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-md rounded-2xl bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Configurar colunas</h2>
            <p className="mt-0.5 text-xs text-slate-400">Renomeie ou oculte as etapas do quadro</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="divide-y divide-slate-100 px-6 py-2">
          {cols.map((col) => {
            const count = taskCounts[col.status] ?? 0;
            return (
              <div key={col.status} className="flex items-center gap-3 py-3">
                {/* Visibility toggle */}
                <button
                  type="button"
                  title={col.hidden ? "Mostrar coluna" : "Ocultar coluna"}
                  onClick={() => toggleHidden(col.status)}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                    col.hidden
                      ? "bg-slate-100 text-slate-300 hover:bg-slate-200 hover:text-slate-500"
                      : "bg-brand-50 text-brand hover:bg-brand/10"
                  }`}
                >
                  {col.hidden ? <EyeOffIcon /> : <EyeIcon />}
                </button>

                {/* Color badge + label input */}
                <div className="flex flex-1 items-center gap-2">
                  <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${col.color}`}>
                    {col.defaultLabel}
                  </span>
                  <input
                    type="text"
                    value={col.label}
                    maxLength={60}
                    disabled={col.hidden}
                    placeholder={col.defaultLabel}
                    onChange={(e) => updateLabel(col.status, e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm text-slate-800 outline-none transition focus:border-brand focus:bg-white focus:ring-1 focus:ring-brand/20 disabled:cursor-not-allowed disabled:opacity-40"
                  />
                </div>

                {/* Task count */}
                <span className="shrink-0 text-xs text-slate-400">
                  {count} {count === 1 ? "tarefa" : "tarefas"}
                </span>
              </div>
            );
          })}
        </div>

        {/* Warnings */}
        <div className="px-6 pb-2 space-y-2">
          {visibleCount < 2 && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              Pelo menos 2 colunas devem ficar visíveis.
            </p>
          )}
          {cols.some((c) => c.hidden && (taskCounts[c.status] ?? 0) > 0) && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
              Há tarefas em colunas que serão ocultadas. Elas continuarão existindo, mas ficarão invisíveis no quadro até a coluna ser reativada.
            </p>
          )}
          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={pending || visibleCount < 2}
            className="rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-50"
          >
            {pending ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </div>
    </div>
  );
}

function EyeIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  );
}

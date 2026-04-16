"use client";

import {
  createProcessStep,
  deleteProcessStep,
  toggleStepVisibility,
  updateProcess,
  updateProcessStep,
} from "@/app/actions/processes";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import Link from "next/link";
import { useState, useTransition } from "react";

export type StepItem = {
  id: string;
  title: string;
  description: string | null;
  occurredAt: string;
  visibleToClient: boolean;
  sortOrder: number;
};

export type ProcessFull = {
  id: string;
  title: string;
  number: string | null;
  description: string | null;
  status: string;
  companyId: string;
  clientId: string | null;
  clientName: string | null;
  assignees: { id: string; name: string }[];
  createdAt: string;
  steps: StepItem[];
};

export type PersonOption = { id: string; name: string };

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Em andamento",
  CLOSED: "Encerrado",
  ARCHIVED: "Arquivado",
};

const STATUS_COLORS: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700",
  CLOSED: "bg-slate-100 text-slate-600",
  ARCHIVED: "bg-amber-50 text-amber-700",
};

export function ProcessDetail({
  process,
  clients,
  lawyers,
  canEdit,
}: {
  process: ProcessFull;
  clients: PersonOption[];
  lawyers: PersonOption[];
  canEdit: boolean;
}) {
  const [openEditProcess, setOpenEditProcess] = useState(false);
  const [openCreateStep, setOpenCreateStep] = useState(false);
  const [editingStep, setEditingStep] = useState<StepItem | null>(null);
  const [deletingStep, setDeletingStep] = useState<StepItem | null>(null);
  const [visibilityMap, setVisibilityMap] = useState<Record<string, boolean>>({});
  const [, startTransition] = useTransition();

  const steps = [...process.steps].sort((a, b) => a.sortOrder - b.sortOrder);

  function handleToggleVisibility(stepId: string, currentVisible: boolean) {
    const next = !currentVisible;
    setVisibilityMap((prev) => ({ ...prev, [stepId]: next }));
    startTransition(async () => {
      try {
        await toggleStepVisibility(stepId, next);
      } catch {
        setVisibilityMap((prev) => ({ ...prev, [stepId]: currentVisible }));
      }
    });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/dashboard/processos" className="inline-flex items-center gap-1.5 text-sm text-slate-500 transition hover:text-brand">
          <ChevronLeftIcon />
          Voltar aos processos
        </Link>
      </div>

      {/* Process info card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">{process.title}</h1>
              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_COLORS[process.status] ?? "bg-slate-100 text-slate-600"}`}>
                {STATUS_LABELS[process.status] ?? process.status}
              </span>
            </div>
            {process.number && (
              <p className="mt-1 font-mono text-sm text-slate-500">Nº {process.number}</p>
            )}
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => setOpenEditProcess(true)}
              className="shrink-0 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 hover:text-brand"
            >
              <EditIcon />
              Editar processo
            </button>
          )}
        </div>
        <div className="grid gap-4 px-6 py-4 sm:grid-cols-2">
          <InfoRow label="Cliente" value={process.clientName} />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Responsáveis</p>
            {process.assignees.length === 0 ? (
              <p className="mt-0.5 text-sm text-slate-300">—</p>
            ) : (
              <div className="mt-1 flex flex-wrap gap-1">
                {process.assignees.map((a) => (
                  <span key={a.id} className="inline-flex rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700">
                    {a.name}
                  </span>
                ))}
              </div>
            )}
          </div>
          <InfoRow label="Aberto em" value={new Date(process.createdAt).toLocaleDateString("pt-BR")} />
          {process.description && (
            <div className="sm:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Observações</p>
              <p className="mt-1 text-sm text-slate-700 whitespace-pre-wrap">{process.description}</p>
            </div>
          )}
        </div>
      </div>

      {/* Steps timeline */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Andamento</h2>
            <p className="mt-0.5 text-sm text-slate-400">
              {steps.length} {steps.length === 1 ? "etapa" : "etapas"}
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => setOpenCreateStep(true)}
              className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
            >
              <PlusIcon />
              <span className="hidden sm:inline">Nova etapa</span>
              <span className="sm:hidden">Nova</span>
            </button>
          )}
        </div>

        <div className="px-6 py-4">
          {steps.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <TimelineEmptyIcon />
              <p className="text-sm font-medium text-slate-500">Nenhuma etapa registrada</p>
              {canEdit && <p className="text-xs text-slate-400">Clique em &ldquo;Nova etapa&rdquo; para registrar o andamento</p>}
            </div>
          ) : (
            <ol className="relative border-l border-slate-200 pl-6 space-y-6">
              {steps.map((step) => {
                const isVisible = visibilityMap[step.id] ?? step.visibleToClient;
                return (
                  <li key={step.id} className="relative">
                    <span className="absolute -left-[25px] flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-brand ring-1 ring-brand/30" />
                    <div className="group rounded-xl border border-slate-100 bg-slate-50/60 p-4 transition hover:bg-white hover:shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-slate-800">{step.title}</p>
                            {isVisible ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand">
                                <EyeOnIcon />
                                Visível ao cliente
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                                <EyeOffIcon />
                                Interno
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {new Date(step.occurredAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}
                          </p>
                          {step.description && (
                            <p className="mt-2 text-sm text-slate-600 whitespace-pre-wrap">{step.description}</p>
                          )}
                        </div>
                        {canEdit && (
                          <div className="flex shrink-0 gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={() => handleToggleVisibility(step.id, isVisible)}
                              className={`rounded-lg p-1.5 transition-colors ${isVisible ? "text-brand hover:bg-brand-50 hover:text-brand-700" : "text-slate-400 hover:bg-slate-100 hover:text-slate-600"}`}
                              title={isVisible ? "Ocultar do cliente" : "Tornar visível ao cliente"}
                            >
                              {isVisible ? <EyeOnIcon size={16} /> : <EyeOffIcon size={16} />}
                            </button>
                            <button type="button" onClick={() => setEditingStep(step)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-brand-50 hover:text-brand" title="Editar etapa">
                              <EditIcon />
                            </button>
                            <button type="button" onClick={() => setDeletingStep(step)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500" title="Excluir etapa">
                              <TrashIcon />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>

      {/* Modals */}
      <AppModal open={openEditProcess} onClose={() => setOpenEditProcess(false)} title="Editar processo">
        <EditProcessForm process={process} clients={clients} lawyers={lawyers} onSubmitted={() => setOpenEditProcess(false)} />
      </AppModal>

      <AppModal open={openCreateStep} onClose={() => setOpenCreateStep(false)} title="Nova etapa">
        <StepForm processId={process.id} onSubmitted={() => setOpenCreateStep(false)} />
      </AppModal>

      <AppModal open={!!editingStep} onClose={() => setEditingStep(null)} title="Editar etapa">
        {editingStep && <StepForm step={editingStep} processId={process.id} onSubmitted={() => setEditingStep(null)} />}
      </AppModal>

      <ConfirmDeleteModal
        open={!!deletingStep}
        description={deletingStep ? `Deseja excluir a etapa "${deletingStep.title}"? Esta ação não poderá ser desfeita.` : ""}
        onCancel={() => setDeletingStep(null)}
        onConfirm={() => {
          if (!deletingStep) return;
          const fd = new FormData();
          fd.set("id", deletingStep.id);
          void deleteProcessStep(fd);
          setDeletingStep(null);
        }}
      />
    </div>
  );
}

/* ── Multi-select responsáveis ── */
function AssigneePicker({
  lawyers,
  selectedIds,
  onChange,
}: {
  lawyers: PersonOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState("");

  function toggle(id: string) {
    onChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  }

  const visible = search.trim()
    ? lawyers.filter((l) => l.name.toLowerCase().includes(search.trim().toLowerCase()))
    : lawyers;

  if (lawyers.length === 0) {
    return <p className="mt-1 text-xs text-slate-400">Nenhum profissional disponível</p>;
  }

  return (
    <div className="mt-1 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
      <div className="relative border-b border-slate-100">
        <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome…"
          className="w-full bg-transparent py-2 pl-9 pr-3 text-sm text-slate-700 placeholder-slate-400 outline-none"
        />
      </div>
      <div className="max-h-36 overflow-y-auto divide-y divide-slate-100">
        {visible.length === 0 ? (
          <p className="px-3 py-2.5 text-xs text-slate-400">Nenhum resultado</p>
        ) : (
          visible.map((l) => {
            const checked = selectedIds.includes(l.id);
            return (
              <label key={l.id} className="flex cursor-pointer items-center gap-3 px-3 py-2.5 transition hover:bg-white">
                <input
                  type="checkbox"
                  name="assigneeIds"
                  value={l.id}
                  checked={checked}
                  onChange={() => toggle(l.id)}
                  className="h-4 w-4 rounded accent-brand"
                />
                <span className="text-sm text-slate-800">{l.name}</span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}

/* ── Edit process form ── */
function EditProcessForm({
  process,
  clients,
  lawyers,
  onSubmitted,
}: {
  process: ProcessFull;
  clients: PersonOption[];
  lawyers: PersonOption[];
  onSubmitted: () => void;
}) {
  const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<string[]>(
    process.assignees.map((a) => a.id)
  );

  return (
    <form action={async (fd) => { await updateProcess(fd); onSubmitted(); }} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={process.id} />

      <div className="sm:col-span-2">
        <label className={labelCls}>Título *</label>
        <input name="title" required minLength={2} defaultValue={process.title} className={inputCls} />
      </div>
      <div>
        <label className={labelCls}>Número (opcional)</label>
        <input name="number" defaultValue={process.number ?? ""} className={inputCls} />
      </div>
      <div>
        <label className={labelCls}>Status</label>
        <select name="status" defaultValue={process.status} className={inputCls}>
          <option value="ACTIVE">Em andamento</option>
          <option value="CLOSED">Encerrado</option>
          <option value="ARCHIVED">Arquivado</option>
        </select>
      </div>
      <div>
        <label className={labelCls}>Cliente (opcional)</label>
        <select name="clientId" defaultValue={process.clientId ?? ""} className={inputCls}>
          <option value="">Nenhum</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div>
        <label className={labelCls}>
          Responsáveis{" "}
          {selectedAssigneeIds.length > 0 && (
            <span className="ml-1 rounded-full bg-brand px-1.5 py-0.5 text-[9px] font-bold text-white">
              {selectedAssigneeIds.length}
            </span>
          )}
        </label>
        <AssigneePicker lawyers={lawyers} selectedIds={selectedAssigneeIds} onChange={setSelectedAssigneeIds} />
      </div>
      <div className="sm:col-span-2">
        <label className={labelCls}>Observações (opcional)</label>
        <textarea name="description" rows={3} defaultValue={process.description ?? ""} className={`${inputCls} resize-none`} />
      </div>
      <div className="sm:col-span-2 flex justify-end pt-2">
        <button type="submit" className="flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600">
          Salvar alterações
        </button>
      </div>
    </form>
  );
}

/* ── Step form ── */
function StepForm({ step, processId, onSubmitted }: { step?: StepItem; processId: string; onSubmitted: () => void; }) {
  const todayStr = new Date().toISOString().split("T")[0];
  const defaultDate = step ? new Date(step.occurredAt).toISOString().split("T")[0] : todayStr;
  const action = step
    ? async (fd: FormData) => { await updateProcessStep(fd); onSubmitted(); }
    : async (fd: FormData) => { await createProcessStep(fd); onSubmitted(); };

  return (
    <form action={action} className="grid gap-4">
      {step ? <input type="hidden" name="id" value={step.id} /> : <input type="hidden" name="processId" value={processId} />}
      <div>
        <label className={labelCls}>Título *</label>
        <input name="title" required minLength={2} defaultValue={step?.title ?? ""} className={inputCls} placeholder="Ex: Petição inicial protocolada" />
      </div>
      <div>
        <label className={labelCls}>Data da etapa *</label>
        <input type="date" name="occurredAt" required defaultValue={defaultDate} className={inputCls} />
      </div>
      <div>
        <label className={labelCls}>Descrição (opcional)</label>
        <textarea name="description" rows={3} defaultValue={step?.description ?? ""} className={`${inputCls} resize-none`} placeholder="Detalhes sobre esta etapa..." />
      </div>
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <input type="checkbox" name="visibleToClient" id="visibleToClient" defaultChecked={step ? step.visibleToClient : true} className="h-4 w-4 rounded accent-brand" />
        <div>
          <label htmlFor="visibleToClient" className="text-sm font-semibold text-slate-800 cursor-pointer">Visível ao cliente</label>
          <p className="text-xs text-slate-400">O cliente poderá ver esta etapa no portal</p>
        </div>
      </div>
      <div className="flex justify-end pt-2">
        <button type="submit" className="flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600">
          {step ? "Salvar alterações" : "Adicionar etapa"}
        </button>
      </div>
    </form>
  );
}

/* ── Helpers ── */
function InfoRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-0.5 text-sm text-slate-700">{value ?? <span className="text-slate-300">—</span>}</p>
    </div>
  );
}

/* ── Shared styles ── */
const inputCls = "mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/10";
const labelCls = "block text-xs font-semibold uppercase tracking-wide text-slate-500";

/* ── Icons ── */
function PlusIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>; }
function EditIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" /></svg>; }
function TrashIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" /></svg>; }
function ChevronLeftIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><path d="M15 18l-6-6 6-6" /></svg>; }
function TimelineEmptyIcon() { return <svg className="h-10 w-10 text-slate-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" /><rect x="9" y="3" width="6" height="4" rx="1" /><path d="M9 12h6M9 16h4" /></svg>; }
function EyeOnIcon({ size = 14 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>;
}
function EyeOffIcon({ size = 14 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" /><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" /><line x1="1" y1="1" x2="23" y2="23" /></svg>;
}
function SearchIcon({ className }: { className?: string }) { return <svg className={`h-4 w-4 ${className ?? ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>; }

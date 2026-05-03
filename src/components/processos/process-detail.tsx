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
import { StepDetailModal, type StepDocumentItem } from "@/components/processos/step-detail-modal";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  fmtBRL,
  maskCpfCnpj,
  PHASE_LABELS,
  RISK_LABELS,
  RISK_COLORS,
  LEGAL_AREAS,
  JUDGMENT_PHASES,
} from "./processes-list";

export type StepItem = {
  id: string;
  title: string;
  description: string | null;
  occurredAt: string;
  visibleToClient: boolean;
  sortOrder: number;
  /** "MANUAL" (editável) ou "DATAJUD" (read-only, vindo da API CNJ). */
  source: string;
  documents: StepDocumentItem[];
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
  authorName: string | null;
  authorDocument: string | null;
  defendantName: string | null;
  defendantDocument: string | null;
  legalArea: string | null;
  caseValue: number | null;
  caseValueVisible: boolean;
  phase: string | null;
  risk: string | null;
  judgmentValue: number | null;
  tribunal: string | null;
  vara: string | null;
  /** Capa DataJud + agendamento (preenchidos quando o CNJ é reconhecido). */
  tribunalAlias: string | null;
  pjeClasse: string | null;
  pjeAssuntos: string | null;
  pjeOrgaoJulgador: string | null;
  pjeGrau: string | null;
  pjeFormato: string | null;
  pjeSistema: string | null;
  pjeDataAjuizamento: string | null;
  lastDatajudSyncAt: string | null;
  lastDatajudError: string | null;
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

/* ── Main component ── */

export function ProcessDetail({
  process,
  clients,
  lawyers,
  canEdit,
  canUploadStepDocs,
}: {
  process: ProcessFull;
  clients: PersonOption[];
  lawyers: PersonOption[];
  canEdit: boolean;
  /** Permissão de upload/exclusão de docs da etapa (ADMIN/MANAGER/USER). */
  canUploadStepDocs: boolean;
}) {
  const [openEditProcess, setOpenEditProcess] = useState(false);
  const [openCreateStep, setOpenCreateStep] = useState(false);
  const [editingStep, setEditingStep] = useState<StepItem | null>(null);
  const [deletingStep, setDeletingStep] = useState<StepItem | null>(null);
  const [openStep, setOpenStep] = useState<StepItem | null>(null);
  const [visibilityMap, setVisibilityMap] = useState<Record<string, boolean>>({});
  const [, startTransition] = useTransition();

  // Timeline cronológica: mais recente primeiro. Mistura MANUAIS e
  // DATAJUD numa única lista (DATAJUD = read-only, sem editar/excluir).
  const steps = [...process.steps].sort(
    (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
  );
  const showJudgment = process.phase ? JUDGMENT_PHASES.includes(process.phase) : false;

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
              {process.risk && (
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${RISK_COLORS[process.risk] ?? "bg-slate-100 text-slate-600"}`}>
                  Risco {RISK_LABELS[process.risk] ?? process.risk}
                </span>
              )}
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

        {/* Info grid */}
        <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
          {/* Partes */}
          <InfoRow label="Autor (polo ativo)" value={
            process.authorName
              ? `${process.authorName}${process.authorDocument ? ` · ${process.authorDocument}` : ""}`
              : null
          } />
          <InfoRow label="Réu (polo passivo)" value={
            process.defendantName
              ? `${process.defendantName}${process.defendantDocument ? ` · ${process.defendantDocument}` : ""}`
              : null
          } />

          {/* Jurídico */}
          <InfoRow
            label="Área do direito"
            value={process.legalArea ? (LEGAL_AREAS.find((a) => a.value === process.legalArea)?.label ?? process.legalArea) : null}
          />
          <InfoRow
            label="Fase processual"
            value={process.phase ? (PHASE_LABELS[process.phase] ?? process.phase) : null}
          />

          {/* Financeiro */}
          {process.caseValue !== null && process.caseValue !== undefined && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Valor da causa</p>
              <div className="mt-0.5 flex items-center gap-2">
                <p className="text-sm text-slate-700">{fmtBRL(process.caseValue)}</p>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${process.caseValueVisible ? "bg-brand-50 text-brand" : "bg-slate-100 text-slate-500"}`}>
                  {process.caseValueVisible ? "Visível ao cliente" : "Oculto"}
                </span>
              </div>
            </div>
          )}
          {showJudgment && process.judgmentValue !== null && process.judgmentValue !== undefined && (
            <InfoRow label="Valor da sentença" value={fmtBRL(process.judgmentValue)} />
          )}

          {/* Tribunal / Vara */}
          {(process.tribunal || process.vara) && (
            <InfoRow
              label="Tribunal / Vara"
              value={[process.tribunal, process.vara].filter(Boolean).join(" · ")}
            />
          )}

          {/* Vínculo */}
          <InfoRow label="Cliente vinculado" value={process.clientName} />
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

      {/* Bloco DataJud — visível somente quando o CNJ foi reconhecido */}
      {process.tribunalAlias && (
        <DatajudSyncCard process={process} canEdit={canEdit} />
      )}

      {/* Movimentações timeline */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Movimentações</h2>
            <p className="mt-0.5 text-sm text-slate-400">
              {steps.length} {steps.length === 1 ? "movimentação" : "movimentações"}
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => setOpenCreateStep(true)}
              className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
            >
              <PlusIcon />
              <span className="hidden sm:inline">Nova movimentação</span>
              <span className="sm:hidden">Nova</span>
            </button>
          )}
        </div>

        <div className="px-6 py-4">
          {steps.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <TimelineEmptyIcon />
              <p className="text-sm font-medium text-slate-500">Nenhuma movimentação registrada</p>
              {canEdit && <p className="text-xs text-slate-400">Clique em &ldquo;Nova movimentação&rdquo; para registrar o andamento</p>}
            </div>
          ) : (
            <ol className="relative border-l border-slate-200 pl-6 space-y-6">
              {steps.map((step) => {
                const isVisible = visibilityMap[step.id] ?? step.visibleToClient;
                const isDatajud = step.source === "DATAJUD";
                return (
                  <li key={step.id} className="relative">
                    <span className={`absolute -left-[25px] flex h-4 w-4 items-center justify-center rounded-full border-2 border-white ring-1 ${isDatajud ? "bg-indigo-500 ring-indigo-500/30" : "bg-brand ring-brand/30"}`} />
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setOpenStep(step)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenStep(step); } }}
                      className="group cursor-pointer rounded-xl border border-slate-100 bg-slate-50/60 p-4 transition hover:bg-white hover:shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-slate-800">{step.title}</p>
                            {isDatajud && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-600">
                                DataJud
                              </span>
                            )}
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
                        {step.documents.length > 0 && (
                          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600" title={`${step.documents.length} documento(s) anexado(s)`}>
                            <PaperclipIcon />
                            {step.documents.length}
                          </span>
                        )}
                        {canEdit && (
                          <div className="flex shrink-0 gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => handleToggleVisibility(step.id, isVisible)}
                              className={`rounded-lg p-1.5 transition-colors ${isVisible ? "text-brand hover:bg-brand-50 hover:text-brand-700" : "text-slate-400 hover:bg-slate-100 hover:text-slate-600"}`}
                              title={isVisible ? "Ocultar do cliente" : "Tornar visível ao cliente"}
                            >
                              {isVisible ? <EyeOnIcon size={16} /> : <EyeOffIcon size={16} />}
                            </button>
                            {/* Movimentações DATAJUD são read-only: o conteúdo
                                vem da API CNJ e é re-sincronizado a cada 2h.
                                Editar/excluir manualmente seria sobrescrito. */}
                            {!isDatajud && (
                              <>
                                <button type="button" onClick={() => setEditingStep(step)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-brand-50 hover:text-brand" title="Editar movimentação">
                                  <EditIcon />
                                </button>
                                <button type="button" onClick={() => setDeletingStep(step)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500" title="Excluir movimentação">
                                  <TrashIcon />
                                </button>
                              </>
                            )}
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

      <AppModal open={openCreateStep} onClose={() => setOpenCreateStep(false)} title="Nova movimentação">
        <StepForm processId={process.id} onSubmitted={() => setOpenCreateStep(false)} />
      </AppModal>

      <AppModal open={!!editingStep} onClose={() => setEditingStep(null)} title="Editar movimentação">
        {editingStep && <StepForm step={editingStep} processId={process.id} onSubmitted={() => setEditingStep(null)} />}
      </AppModal>

      <StepDetailModal
        open={!!openStep}
        onClose={() => setOpenStep(null)}
        step={openStep}
        canUpload={canUploadStepDocs}
      />

      <ConfirmDeleteModal
        open={!!deletingStep}
        description={deletingStep ? `Deseja excluir a movimentação "${deletingStep.title}"? Esta ação não poderá ser desfeita.` : ""}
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

/* ── Bloco "Sincronização DataJud" ── */

function DatajudSyncCard({
  process,
  canEdit,
}: {
  process: ProcessFull;
  canEdit: boolean;
}) {
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  async function handleSync() {
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/pje/sync/${process.id}`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        newMovements?: number;
      };
      if (data.ok) {
        setFeedback({
          ok: true,
          msg:
            data.newMovements && data.newMovements > 0
              ? `Sincronizado · ${data.newMovements} nova(s) movimentação(ões).`
              : "Sincronizado · sem novidades.",
        });
        setTimeout(() => window.location.reload(), 600);
      } else {
        setFeedback({ ok: false, msg: data.error ?? "Falha ao sincronizar." });
      }
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : "Falha ao sincronizar.",
      });
    } finally {
      setSyncing(false);
    }
  }

  const lastSyncLabel = process.lastDatajudSyncAt
    ? new Date(process.lastDatajudSyncAt).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "nunca";

  const ajuizLabel = process.pjeDataAjuizamento
    ? new Date(process.pjeDataAjuizamento).toLocaleDateString("pt-BR")
    : null;

  return (
    <div className="overflow-hidden rounded-2xl border border-indigo-100 bg-indigo-50/30 shadow-sm">
      <div className="flex items-start justify-between gap-3 border-b border-indigo-100/70 px-6 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500 text-white">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                <path d="M21 12a9 9 0 11-3-6.7" />
                <path d="M21 4v5h-5" />
              </svg>
            </span>
            <h2 className="text-base font-semibold text-slate-900">Sincronização DataJud (CNJ)</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {process.tribunalAlias?.toUpperCase()} · Última atualização: {lastSyncLabel}
            {" · "}Cadência automática a cada ~2h (pausada das 22h às 06h).
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {syncing ? (
              <>
                <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                  <path d="M21 12a9 9 0 11-9-9" strokeLinecap="round" />
                </svg>
                Sincronizando…
              </>
            ) : (
              <>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                  <path d="M21 12a9 9 0 11-3-6.7" />
                  <path d="M21 4v5h-5" />
                </svg>
                Sincronizar agora
              </>
            )}
          </button>
        )}
      </div>

      {feedback && (
        <div className={`px-6 py-2 text-xs ${feedback.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
          {feedback.msg}
        </div>
      )}

      {process.lastDatajudError && !feedback?.ok && (
        <div className="px-6 py-2 text-xs bg-amber-50 text-amber-800">
          Última falha: {process.lastDatajudError}
        </div>
      )}

      {(process.pjeClasse || process.pjeAssuntos || process.pjeOrgaoJulgador || process.pjeGrau || process.pjeFormato || process.pjeSistema || ajuizLabel) && (
        <div className="grid gap-4 px-6 py-4 sm:grid-cols-2">
          {process.pjeClasse && <InfoRow label="Classe" value={process.pjeClasse} />}
          {process.pjeOrgaoJulgador && <InfoRow label="Órgão julgador" value={process.pjeOrgaoJulgador} />}
          {process.pjeAssuntos && <InfoRow label="Assuntos" value={process.pjeAssuntos} />}
          {process.pjeGrau && <InfoRow label="Grau" value={process.pjeGrau} />}
          {process.pjeFormato && <InfoRow label="Formato" value={process.pjeFormato} />}
          {process.pjeSistema && <InfoRow label="Sistema" value={process.pjeSistema} />}
          {ajuizLabel && <InfoRow label="Ajuizamento" value={ajuizLabel} />}
        </div>
      )}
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
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  const unselected = lawyers.filter((l) => !selectedIds.includes(l.id));
  const visible = search.trim()
    ? unselected.filter((l) => l.name.toLowerCase().includes(search.trim().toLowerCase()))
    : unselected;

  function add(id: string) {
    onChange([...selectedIds, id]);
    setSearch("");
  }

  function remove(id: string) {
    onChange(selectedIds.filter((x) => x !== id));
  }

  useEffect(() => {
    if (!open) return;
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [open]);

  if (lawyers.length === 0) {
    return <p className="mt-1 text-xs text-slate-400">Nenhum profissional disponível</p>;
  }

  return (
    <div ref={ref} className="relative mt-1">
      {/* Hidden inputs for form submission */}
      {selectedIds.map((id) => (
        <input key={id} type="hidden" name="assigneeIds" value={id} />
      ))}

      {/* Chips trigger */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => e.key === "Enter" && setOpen((o) => !o)}
        className="min-h-[42px] flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 cursor-pointer transition hover:bg-white"
      >
        {selectedIds.length === 0 ? (
          <span className="px-1 text-sm text-slate-400">Selecionar responsáveis…</span>
        ) : (
          selectedIds.map((id) => {
            const lawyer = lawyers.find((l) => l.id === id);
            if (!lawyer) return null;
            return (
              <span key={id} className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand">
                {lawyer.name}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); remove(id); }}
                  className="rounded-full text-brand/60 hover:text-brand"
                >
                  <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
                </button>
              </span>
            );
          })
        )}
        <svg className={`ml-auto h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </div>

      {/* Dropdown */}
      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="relative border-b border-slate-100">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              autoFocus
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome…"
              className="w-full bg-transparent py-2 pl-9 pr-3 text-sm text-slate-700 placeholder-slate-400 outline-none"
            />
          </div>
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-50">
            {visible.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-400">
                {unselected.length === 0 ? "Todos os responsáveis foram selecionados" : "Nenhum resultado"}
              </p>
            ) : (
              visible.map((l) => (
                <button
                  type="button"
                  key={l.id}
                  onClick={() => add(l.id)}
                  className="w-full px-3 py-2 text-left text-sm text-slate-800 transition hover:bg-slate-50"
                >
                  {l.name}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Compact combobox dropdown ── */

function ComboboxPicker({
  options,
  selectedId,
  onSelect,
  emptyLabel = "Nenhum",
  placeholder = "Selecionar…",
}: {
  options: { id: string; name: string }[];
  selectedId: string;
  onSelect: (opt: { id: string; name: string } | null) => void;
  emptyLabel?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  const selectedName = options.find((o) => o.id === selectedId)?.name ?? "";

  const visible = search.trim()
    ? options.filter((o) => o.name.toLowerCase().includes(search.trim().toLowerCase()))
    : options;

  function handleSelect(opt: { id: string; name: string } | null) {
    onSelect(opt);
    setOpen(false);
    setSearch("");
  }

  useEffect(() => {
    if (!open) return;
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [open]);

  return (
    <div ref={ref} className="relative mt-1">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-left outline-none transition hover:bg-white focus:border-brand focus:ring-2 focus:ring-brand/10 ${selectedId ? "text-slate-900" : "text-slate-400"}`}
      >
        <span className="truncate">{selectedId ? selectedName : placeholder}</span>
        <svg className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="relative border-b border-slate-100">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              autoFocus
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome…"
              className="w-full bg-transparent py-2 pl-9 pr-3 text-sm text-slate-700 placeholder-slate-400 outline-none"
            />
          </div>
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-50">
            <button
              type="button"
              onClick={() => handleSelect(null)}
              className={`w-full px-3 py-2 text-left text-sm transition hover:bg-slate-50 ${!selectedId ? "font-semibold text-brand" : "text-slate-400"}`}
            >
              {emptyLabel}
            </button>
            {visible.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-400">Nenhum resultado</p>
            ) : (
              visible.map((o) => (
                <button
                  type="button"
                  key={o.id}
                  onClick={() => handleSelect(o)}
                  className={`w-full px-3 py-2 text-left text-sm transition hover:bg-slate-50 ${selectedId === o.id ? "font-semibold text-brand" : "text-slate-800"}`}
                >
                  {o.name}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Party picker ── */

function PartyPicker({
  nameField,
  documentField,
  initial,
  clients,
  label,
}: {
  nameField: string;
  documentField: string;
  initial: { name?: string | null; document?: string | null };
  clients: PersonOption[];
  label: string;
}) {
  const [mode, setMode] = useState<"CLIENT" | "MANUAL">(
    initial.name ? "MANUAL" : "CLIENT"
  );
  const [name, setName] = useState(initial.name ?? "");
  const [document, setDocument] = useState(initial.document ?? "");
  const [selectedClientId, setSelectedClientId] = useState(
    clients.find((c) => c.name === (initial.name ?? ""))?.id ?? ""
  );

  function handleClientSelect(opt: { id: string; name: string } | null) {
    setSelectedClientId(opt?.id ?? "");
    setName(opt?.name ?? "");
    setDocument("");
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <div className="ml-auto flex rounded-lg border border-slate-200 bg-white overflow-hidden text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => { setMode("CLIENT"); setName(""); setDocument(""); setSelectedClientId(""); }}
            className={`px-2.5 py-1 transition ${mode === "CLIENT" ? "bg-brand text-white" : "text-slate-500 hover:bg-slate-50"}`}
          >
            Cliente
          </button>
          <button
            type="button"
            onClick={() => setMode("MANUAL")}
            className={`px-2.5 py-1 transition ${mode === "MANUAL" ? "bg-brand text-white" : "text-slate-500 hover:bg-slate-50"}`}
          >
            Manual
          </button>
        </div>
      </div>

      {mode === "CLIENT" ? (
        clients.length === 0 ? (
          <p className="text-xs text-slate-400 px-1">Nenhum cliente disponível</p>
        ) : (
          <ComboboxPicker
            options={clients}
            selectedId={selectedClientId}
            onSelect={handleClientSelect}
            emptyLabel="Nenhum"
            placeholder="Selecionar cliente…"
          />
        )
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            placeholder="Nome completo"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputCls}
          />
          <input
            type="text"
            placeholder="CPF / CNPJ"
            value={document}
            onChange={(e) => setDocument(maskCpfCnpj(e.target.value))}
            className={inputCls}
          />
        </div>
      )}

      <input type="hidden" name={nameField} value={name} />
      <input type="hidden" name={documentField} value={document} />
    </div>
  );
}

/* ── Section divider ── */

function SectionDivider({ title }: { title: string }) {
  return (
    <div className="sm:col-span-2 flex items-center gap-3 pt-2">
      <p className="shrink-0 text-[11px] font-bold uppercase tracking-widest text-slate-400">{title}</p>
      <div className="flex-1 border-t border-slate-100" />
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
  const [selectedClientId, setSelectedClientId] = useState(process.clientId ?? "");
  const [phase, setPhase] = useState(process.phase ?? "");
  const showJudgment = JUDGMENT_PHASES.includes(phase);

  return (
    <form action={async (fd) => { await updateProcess(fd); onSubmitted(); }} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={process.id} />

      {/* Identificação */}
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

      {/* Partes */}
      <SectionDivider title="Partes" />
      <div className="sm:col-span-2">
        <PartyPicker
          label="Autor (polo ativo)"
          nameField="authorName"
          documentField="authorDocument"
          initial={{ name: process.authorName, document: process.authorDocument }}
          clients={clients}
        />
      </div>
      <div className="sm:col-span-2">
        <PartyPicker
          label="Réu (polo passivo)"
          nameField="defendantName"
          documentField="defendantDocument"
          initial={{ name: process.defendantName, document: process.defendantDocument }}
          clients={clients}
        />
      </div>

      {/* Vínculo */}
      <SectionDivider title="Vínculo" />
      <div>
        <label className={labelCls}>Cliente vinculado (opcional)</label>
        <ComboboxPicker
          options={clients}
          selectedId={selectedClientId}
          onSelect={(opt) => setSelectedClientId(opt?.id ?? "")}
          emptyLabel="Nenhum"
          placeholder="Selecionar cliente…"
        />
        <input type="hidden" name="clientId" value={selectedClientId} />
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

      {/* Jurídico */}
      <SectionDivider title="Dados jurídicos" />
      <div>
        <label className={labelCls}>Área do direito</label>
        <select name="legalArea" defaultValue={process.legalArea ?? ""} className={inputCls}>
          <option value="">Selecione...</option>
          {LEGAL_AREAS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
        </select>
      </div>
      <div>
        <label className={labelCls}>Fase processual</label>
        <select name="phase" value={phase} onChange={(e) => setPhase(e.target.value)} className={inputCls}>
          <option value="">Selecione...</option>
          <option value="CONHECIMENTO">Conhecimento</option>
          <option value="INSTRUCAO">Instrução</option>
          <option value="CUMPRIMENTO">Cumprimento</option>
          <option value="EXECUCAO">Execução</option>
        </select>
      </div>
      <div>
        <label className={labelCls}>Risco</label>
        <select name="risk" defaultValue={process.risk ?? ""} className={inputCls}>
          <option value="">Selecione...</option>
          <option value="MUITO_BAIXO">Muito Baixo</option>
          <option value="BAIXO">Baixo</option>
          <option value="MEDIO">Médio</option>
          <option value="ALTO">Alto</option>
          <option value="MUITO_ALTO">Muito Alto</option>
        </select>
      </div>
      <div>
        <label className={labelCls}>Tribunal (opcional)</label>
        <input type="text" name="tribunal" defaultValue={process.tribunal ?? ""} className={inputCls} placeholder="Ex: TJSP" />
      </div>
      <div>
        <label className={labelCls}>Vara (opcional)</label>
        <input type="text" name="vara" defaultValue={process.vara ?? ""} className={inputCls} placeholder="Ex: 3ª Vara Cível" />
      </div>

      {/* Financeiro */}
      <SectionDivider title="Financeiro" />
      <div>
        <label className={labelCls}>Valor da causa (R$)</label>
        <input
          type="text"
          name="caseValue"
          defaultValue={process.caseValue != null ? String(process.caseValue) : ""}
          className={inputCls}
          placeholder="Ex: 15000,00"
        />
      </div>
      <div className="flex items-end pb-2.5">
        <label className="flex cursor-pointer items-center gap-2.5">
          <input
            type="checkbox"
            name="caseValueVisible"
            defaultChecked={process.caseValueVisible}
            className="h-4 w-4 rounded accent-brand"
          />
          <span className="text-sm text-slate-700">Exibir valor da causa ao cliente</span>
        </label>
      </div>

      {showJudgment && (
        <div className="sm:col-span-2">
          <label className={labelCls}>Valor da sentença (R$)</label>
          <input
            type="text"
            name="judgmentValue"
            defaultValue={process.judgmentValue != null ? String(process.judgmentValue) : ""}
            className={inputCls}
            placeholder="Ex: 12000,00"
          />
        </div>
      )}

      {/* Observações */}
      <SectionDivider title="Observações" />
      <div className="sm:col-span-2">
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

/* ── Step / Movimentação form ── */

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
        <label className={labelCls}>Data da movimentação *</label>
        <input type="date" name="occurredAt" required defaultValue={defaultDate} className={inputCls} />
      </div>

      <div>
        <label className={labelCls}>Descrição (opcional)</label>
        <textarea name="description" rows={3} defaultValue={step?.description ?? ""} className={`${inputCls} resize-none`} placeholder="Detalhes sobre esta movimentação..." />
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <input
          type="checkbox"
          name="visibleToClient"
          id="visibleToClient"
          defaultChecked={step ? step.visibleToClient : false}
          className="h-4 w-4 rounded accent-brand"
        />
        <div>
          <label htmlFor="visibleToClient" className="text-sm font-semibold text-slate-800 cursor-pointer">Visível ao cliente</label>
          <p className="text-xs text-slate-400">O cliente poderá ver esta movimentação no portal</p>
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button type="submit" className="flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600">
          {step ? "Salvar alterações" : "Adicionar movimentação"}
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
function PaperclipIcon() { return <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 1 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>; }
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

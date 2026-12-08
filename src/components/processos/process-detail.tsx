"use client";

import {
  createProcessStep,
  deleteProcessStep,
  toggleStepVisibility,
  updateProcess,
  updateProcessHearings,
  updateProcessStep,
  createExternalLawyer,
  updateExternalLawyer,
  deleteExternalLawyer,
} from "@/app/actions/processes";
import { ProcessDocumentsCrud } from "@/components/processos/process-documents-crud";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { StepDetailModal, type StepDocumentItem } from "@/components/processos/step-detail-modal";
import { ProcessJudicialFields, type ProcessJudicialData } from "@/components/processos/process-judicial-fields";
import { ProcessHearingsEditor } from "@/components/processos/process-hearings-editor";
import type { ProcessHearingView } from "@/lib/process-hearings";
import { resolveJudicialDisplayValues } from "@/lib/process-judicial-display";
import {
  MniProcessPanel,
  type MniIntimationItem,
  type MniOperationItem,
} from "@/components/processos/mni-process-panel";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import {
  fmtBRL,
  maskCpfCnpj,
  PHASE_LABELS,
  RISK_LABELS,
  RISK_COLORS,
  LEGAL_AREAS,
  JUDGMENT_PHASES,
  ProcessPartiesEditor,
  type PartyItem,
} from "./processes-list";

export type StepItem = {
  id: string;
  title: string;
  description: string | null;
  occurredAt: string;
  visibleToClient: boolean;
  sortOrder: number;
  /** "MANUAL" (editável), "DATAJUD" ou "JUDIT" (fontes externas read-only). */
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
  dataProviderOverride: "DATAJUD" | "JUDIT" | null;
  clientDataProvider: "DATAJUD" | "JUDIT" | null;
  effectiveDataProvider: "DATAJUD" | "JUDIT";
  interestedClients: { id: string; name: string }[];
  assignees: { id: string; name: string }[];
  createdAt: string;
  parties: PartyItem[];
  externalLawyers: ExternalLawyerItem[];
  hearings: ProcessHearingView[];
  judicialData: ProcessJudicialData;
  legalArea: string | null;
  caseValue: string | null;
  caseValueVisible: boolean;
  phase: string | null;
  risk: string | null;
  judgmentValue: string | null;
  tribunal: string | null;
  vara: string | null;
  distributedAt: string | null;
  lastDistributionAt: string | null;
  /** Capa DataJud + agendamento (preenchidos quando o CNJ é reconhecido). */
  tribunalAlias: string | null;
  syncEligible: boolean;
  caseClassDescription: string | null;
  pjeAssuntos: string | null;
  judicialBody: string | null;
  courtInstance: string | null;
  pjeFormato: string | null;
  pjeSistema: string | null;
  filingDate: string | null;
  lastDatajudSyncAt: string | null;
  lastDatajudError: string | null;
  lastSyncProvider: "DATAJUD" | "JUDIT" | null;
  lastProviderSyncAt: string | null;
  lastProviderError: string | null;
  providerMetadata: Record<string, string>;
  defaultDataProvider: "DATAJUD" | "JUDIT";
  providerAvailability: {
    provider: "DATAJUD" | "JUDIT";
    available: boolean;
    reason?: string;
  }[];
  juditTrackingId: string | null;
  juditTrackingStatus: string | null;
  juditTrackingUpdatedAt: string | null;
  steps: StepItem[];
};

export type ExternalLawyerItem = {
  id: string;
  name: string;
  oabNumber: string | null;
  oabState: string | null;
  document: string | null;
  email: string | null;
  partyIds: string[];
};

export type PersonOption = {
  id: string;
  name: string;
  processDataProvider?: "DATAJUD" | "JUDIT";
  juditTrackingDefault?: boolean;
};

export type ProcessDocItem = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: Date;
  uploadedBy: { name: string } | null;
};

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
  canUploadProcessDocs,
  processDocuments,
  backUrl,
  mni,
}: {
  process: ProcessFull;
  clients: PersonOption[];
  lawyers: PersonOption[];
  canEdit: boolean;
  canUploadStepDocs: boolean;
  canUploadProcessDocs: boolean;
  processDocuments: ProcessDocItem[];
  backUrl?: string;
  mni: {
    hasCredential: boolean;
    tribunalLabel: string | null;
    intimations: MniIntimationItem[];
    operations: MniOperationItem[];
  };
}) {
  const [activeTab, setActiveTab] = useState<"dados" | "documentos">("dados");
  const [openEditProcess, setOpenEditProcess] = useState(false);
  const [openCreateStep, setOpenCreateStep] = useState(false);
  const [editingStep, setEditingStep] = useState<StepItem | null>(null);
  const [deletingStep, setDeletingStep] = useState<StepItem | null>(null);
  const [openStep, setOpenStep] = useState<StepItem | null>(null);
  const [visibilityMap, setVisibilityMap] = useState<Record<string, boolean>>({});
  const [, startTransition] = useTransition();

  // Timeline cronológica: mais recente primeiro. Mistura MANUAIS e
   // fontes externas numa única lista (read-only, sem editar/excluir).
  const steps = [...process.steps].sort(
    (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
  );
  const showJudgment = process.phase ? JUDGMENT_PHASES.includes(process.phase) : false;
  const judicialDisplay = resolveJudicialDisplayValues({
    ...process.judicialData,
    pjeAssuntos: process.pjeAssuntos,
    providerMetadata: process.providerMetadata,
  });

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
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link href={backUrl ?? "/dashboard/processos"} className="inline-flex items-center gap-1.5 text-sm text-slate-500 transition hover:text-brand">
          <ChevronLeftIcon />
          {backUrl ? "Voltar ao cliente" : "Voltar aos processos"}
        </Link>
      </div>

      {/* Tab bar */}
      <div className="flex border-b border-slate-200 dark:border-zinc-800">
        {(["dados", "documentos"] as const).map((tab) => {
          const isActive = activeTab === tab;
          const label =
            tab === "dados"
              ? "Dados Gerais"
              : processDocuments.length > 0
              ? `Documentos (${processDocuments.length})`
              : "Documentos";
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-5 py-2.5 text-sm font-semibold transition border-b-2 -mb-px ${
                isActive
                  ? "border-brand text-brand"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {activeTab === "dados" && (
      <>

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
          <DetailSectionHeading title="Dados judiciais" />
          <PartiesBlock label="Polo ativo" parties={process.parties.filter((p) => p.pole === "ACTIVE")} />
          <PartiesBlock label="Polo passivo" parties={process.parties.filter((p) => p.pole === "PASSIVE")} />
          <PartiesBlock
            label="Outros participantes"
            parties={process.parties.filter((p) => p.pole !== "ACTIVE" && p.pole !== "PASSIVE")}
          />

          <InfoRow label="Tribunal" value={judicialDisplay.tribunal} />
          <InfoRow label="Jurisdição" value={judicialDisplay.jurisdiction} />
          <InfoRow label="Instância / grau" value={judicialDisplay.courtInstance} />
          <InfoRow label="Vara" value={process.judicialData.vara} />
          <InfoRow label="Código da classe" value={judicialDisplay.caseClassCode} />
          <InfoRow label="Descrição da classe" value={judicialDisplay.caseClassDescription} />
          <InfoRow label="Abreviação da classe" value={judicialDisplay.caseClassAbbreviation} />
          <InfoRow label="Órgão julgador" value={judicialDisplay.judicialBody} />
          <InfoRow
            label="Nível de sigilo"
            value={process.judicialData.confidentialityLevel === null ? null : String(process.judicialData.confidentialityLevel)}
          />
          <InfoRow label="Segredo de justiça" value={nullableBooleanLabel(process.judicialData.secretJustice)} />
          <InfoRow label="Juízo 100% digital" value={nullableBooleanLabel(process.judicialData.digitalCourt)} />
          <InfoRow label="Justiça gratuita — pedido" value={nullableBooleanLabel(process.judicialData.legalAidRequested)} />
          <InfoRow label="Justiça gratuita — concessão" value={nullableBooleanLabel(process.judicialData.legalAidGranted)} />
          <InfoRow label="Tutela / liminar" value={nullableBooleanLabel(process.judicialData.tutelaLiminar)} />
          <InfoRow label="Cargo judicial" value={process.judicialData.judicialPosition} />
          <InfoRow label="Competência" value={process.judicialData.competence} />
          <InfoRow label="Relator" value={process.judicialData.rapporteur} />
          <InfoRow label="Órgão colegiado" value={process.judicialData.collegiateBody} />
          <InfoRow label="Processo de referência" value={process.judicialData.referenceProcessNumber} />
          <InfoRow label="Distribuição original" value={formatOptionalDate(judicialDisplay.distributedAt)} />
          <InfoRow label="Última distribuição" value={formatOptionalDate(judicialDisplay.lastDistributionAt)} />
          <InfoRow label="Autuação" value={formatOptionalDate(judicialDisplay.autuationAt)} />
          <InfoRow label="Ajuizamento" value={formatOptionalDate(judicialDisplay.filingDate)} />
          <InfoRow label="Data do último movimento" value={formatOptionalDate(judicialDisplay.lastMovementAt)} />
          <InfoRow label="Formato processual" value={process.pjeFormato} />
          <InfoRow label="Sistema de origem" value={process.pjeSistema} />
          {judicialDisplay.lastMovementText && (
            <div className="sm:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Texto do último movimento</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{judicialDisplay.lastMovementText}</p>
            </div>
          )}
          {judicialDisplay.subjects.length > 0 ? (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Assuntos</p>
              <ul className="mt-1 space-y-1 text-sm text-slate-700">
                {judicialDisplay.subjects.map((subject) => (
                  <li key={subject.id}>{subject.code ? `${subject.code} · ` : ""}{subject.description}</li>
                ))}
              </ul>
            </div>
          ) : judicialDisplay.legacySubjects ? (
            <InfoRow label="Assuntos" value={judicialDisplay.legacySubjects} />
          ) : null}
          {process.judicialData.priorities.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Prioridades</p>
              <ul className="mt-1 space-y-1 text-sm text-slate-700">
                {process.judicialData.priorities.map((priority) => (
                  <li key={priority.id}>{priority.code ? `${priority.code} · ` : ""}{priority.label}</li>
                ))}
              </ul>
            </div>
          )}

          <DetailSectionHeading title="Gestão interna" />
          <InfoRow label="Status do processo" value={STATUS_LABELS[process.status] ?? process.status} />
          <InfoRow
            label="Área do direito"
            value={process.legalArea ? (LEGAL_AREAS.find((a) => a.value === process.legalArea)?.label ?? process.legalArea) : null}
          />
          <InfoRow
            label="Fase processual"
            value={process.phase ? (PHASE_LABELS[process.phase] ?? process.phase) : null}
          />
          <InfoRow label="Risco" value={process.risk ? (RISK_LABELS[process.risk] ?? process.risk) : null} />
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
          {/* Vínculo interno: cliente do portal e advogados responsáveis */}
          <InfoRow label="Cliente vinculado" value={process.clientName} />
          {process.interestedClients.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Outros Interessados</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {process.interestedClients.map((c) => (
                  <span key={c.id} className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                    {c.name}
                  </span>
                ))}
              </div>
            </div>
          )}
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

          <InfoRow label="Aberto em" value={new Date(process.createdAt).toLocaleDateString("pt-BR", { timeZone: "America/Recife" })} />

          {process.description && (
            <div className="sm:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Observações internas</p>
              <p className="mt-1 text-sm text-slate-700 whitespace-pre-wrap">{process.description}</p>
            </div>
          )}
        </div>
      </div>

      <ExternalLawyersCrud
        processId={process.id}
        parties={process.parties}
        externalLawyers={process.externalLawyers}
        canManage={canEdit}
      />

      <ProcessHearingsPanel
        processId={process.id}
        hearings={process.hearings}
        canManage={canEdit}
      />

      {/* Sincronização disponível para qualquer número CNJ normalizado. */}
      {process.syncEligible && (
        <ProcessSyncCard process={process} canEdit={canEdit} />
      )}

      {/* Bloco MNI — oculto */}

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
                const isExternal = step.source === "DATAJUD" || step.source === "JUDIT";
                const sourceLabel = step.source === "DATAJUD" ? "DataJud" : step.source === "JUDIT" ? "Judit" : "Manual";
                return (
                  <li key={step.id} className="relative">
                      <span className={`absolute -left-[25px] flex h-4 w-4 items-center justify-center rounded-full border-2 border-white ring-1 ${isExternal ? "bg-indigo-500 ring-indigo-500/30" : "bg-brand ring-brand/30"}`} />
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
                            {isExternal && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-600">
                                {sourceLabel}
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
                            {new Date(step.occurredAt).toLocaleString("pt-BR", {
                              day: "2-digit",
                              month: "long",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                              timeZone: "America/Recife",
                            })}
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
                             {/* Movimentações externas são read-only: o conteúdo
                                 vem do provedor e é re-sincronizado automaticamente.
                                Editar/excluir manualmente seria sobrescrito. */}
                            {!isExternal && (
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

      </>
      )}

      {activeTab === "documentos" && (
        <ProcessDocumentsCrud
          initialDocs={processDocuments}
          processId={process.id}
          canUpload={canUploadProcessDocs}
        />
      )}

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

function ProcessHearingsPanel({
  processId,
  hearings,
  canManage,
}: {
  processId: string;
  hearings: ProcessHearingView[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function saveHearings(formData: FormData) {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await updateProcessHearings(formData);
      setSaved(true);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível salvar as audiências.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-6 py-5">
        <h2 className="text-base font-semibold text-slate-900">Audiências judiciais</h2>
        <p className="mt-1 text-sm text-slate-500">
          Datas e horários em BRT. O registro aqui não cria compromissos na agenda.
        </p>
      </div>
      <div className="px-6 py-5">
        {canManage ? (
          <form action={saveHearings} className="space-y-4">
            <input type="hidden" name="processId" value={processId} />
            <ProcessHearingsEditor initial={hearings} />
            {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
            {saved && <p className="text-sm text-emerald-700" role="status">Audiências salvas.</p>}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-60"
              >
                {saving ? "Salvando…" : "Salvar audiências"}
              </button>
            </div>
          </form>
        ) : (
          <ProcessHearingsEditor initial={hearings} editable={false} />
        )}
      </div>
    </section>
  );
}

/* ── Bloco de sincronização por provedor ── */

function ProcessSyncCard({
  process,
  canEdit,
}: {
  process: ProcessFull;
  canEdit: boolean;
}) {
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [trackingBusy, setTrackingBusy] = useState(false);
  const [trackingConfirmationOpen, setTrackingConfirmationOpen] = useState(false);
  const provider = process.effectiveDataProvider;
  const selected = process.providerAvailability.find((item) => item.provider === provider);
  const lastProviderLabel = process.lastSyncProvider === "JUDIT" ? "Judit" : "DataJud";
  const initialTrackingActive = !!process.juditTrackingId;
  const [trackingActive, setTrackingActive] = useState(initialTrackingActive);

  async function handleSync() {
    if (!selected?.available) {
      setFeedback({
        ok: false,
        msg: `${selected?.reason ?? "Fonte indisponível"} Configure em Configurações → Provedores de Dados.`,
      });
      return;
    }
    setSyncing(true);
    setFeedback(null);
    try {
      const startedAt = Date.now();
      let data: {
        ok?: boolean;
        error?: string;
        newMovements?: number;
        pending?: boolean;
        pendingKind?: "query" | "attachments";
        pendingAttachments?: number;
      };
      do {
        const res = await fetch(`/api/pje/sync/${process.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });
        data = (await res.json().catch(() => ({}))) as typeof data;
        if (!data.pending || !data.ok || data.pendingKind === "attachments") break;
        setFeedback({
          ok: true,
          msg: "Consultando o tribunal pela Judit. Isso pode levar alguns minutos…",
        });
        await new Promise((resolve) => setTimeout(resolve, 3_000));
      } while (Date.now() - startedAt < 175_000);

      if (data.pending && data.ok) {
        const documentCount = data.pendingAttachments ?? 0;
        setFeedback({
          ok: true,
          msg:
            data.pendingKind === "attachments"
              ? `${documentCount} documento(s) foram localizado(s), mas a Judit ainda não os liberou para download. As movimentações já estão atualizadas; repetir a sincronização agora não acelera a liberação dos arquivos.`
              : "A Judit ainda está consultando o tribunal. Você pode sair desta tela; o resultado será aproveitado na próxima sincronização.",
        });
        return;
      }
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

  async function activateTracking() {
    if (trackingActive) return;
    setTrackingBusy(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/processes/${process.id}/judit-tracking`, {
        method: "POST",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Não foi possível ativar o monitoramento.");
      setTrackingActive(true);
      setFeedback({
        ok: true,
        msg: "Monitoramento Judit ativado permanentemente. A atualização ocorrerá diariamente às 02:00, com anexos.",
      });
      setTimeout(() => window.location.reload(), 700);
    } catch (error) {
      setFeedback({ ok: false, msg: error instanceof Error ? error.message : "Falha ao ativar monitoramento." });
    } finally {
      setTrackingBusy(false);
    }
  }

  const lastSyncLabel = process.lastProviderSyncAt
    ? new Date(process.lastProviderSyncAt).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Sao_Paulo",
      })
    : "nunca";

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
            <h2 className="text-base font-semibold text-slate-900">Sincronização processual</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Fonte definida: {provider === "JUDIT" ? "Judit" : "DataJud"}
            {process.dataProviderOverride ? " (escolhida neste processo)" : process.clientDataProvider ? " (herdada do cliente)" : " (padrão do escritório)"}
            {" · "}{process.tribunalAlias?.toUpperCase() ?? "CNJ válido"} · Última atualização {process.lastSyncProvider ? `via ${lastProviderLabel}: ` : ""}{lastSyncLabel}
             {" · "}{trackingActive ? "Monitoramento Judit diário ativo." : "Monitoramento automático desativado."}
          </p>
        </div>
        {canEdit && (
          <div className="flex shrink-0 flex-col items-stretch gap-2 sm:flex-row sm:items-center">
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
          </div>
        )}
      </div>

      {canEdit && (
        <div className="flex items-center justify-between gap-3 border-t border-indigo-100/70 px-6 py-3 text-xs">
          <span className="text-slate-600">
            {trackingActive
              ? "Monitoramento Judit permanente ativo · chamadas diárias às 02:00 com anexos; pode gerar cobranças e não pode ser desativado."
              : provider === "JUDIT"
                ? "Monitoramento Judit não ativado. Ativar cria chamadas diárias permanentes e pode gerar cobranças."
                : "Fonte DataJud selecionada. Nenhuma consulta Judit recorrente está ativa."}
          </span>
          {provider === "JUDIT" && !trackingActive && (
            <button
              type="button"
              onClick={() => setTrackingConfirmationOpen(true)}
              disabled={trackingBusy}
              className="rounded-xl bg-emerald-700 px-3 py-2 font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {trackingBusy ? "Ativando…" : "Ativar monitoramento diário"}
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div className={`px-6 py-2 text-xs ${feedback.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
          {feedback.msg}
        </div>
      )}

      {process.lastProviderError && !feedback?.ok && (
        <div className="px-6 py-2 text-xs bg-amber-50 text-amber-800">
          Última falha: {process.lastProviderError}
        </div>
      )}

      {!selected?.available && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-100 bg-amber-50 px-6 py-3 text-xs text-amber-800">
          <span>{selected?.reason ?? "Esta fonte não está configurada."}</span>
          <Link href="/dashboard/configuracoes/provedores" className="font-semibold text-brand hover:underline">
            Abrir Provedores de Dados
          </Link>
        </div>
      )}

      {Object.entries(process.providerMetadata).filter(([label]) => !shouldHideProviderMetadata(label)).length > 0 && (
        <div className="grid gap-4 px-6 py-4 sm:grid-cols-2">
          {Object.entries(process.providerMetadata).filter(([label]) => !shouldHideProviderMetadata(label)).map(([label, value]) => (
            <InfoRow key={label} label={label} value={value} />
          ))}
        </div>
      )}
      <AppModal
        open={trackingConfirmationOpen}
        title="Ativar monitoramento Judit permanente?"
        onClose={() => setTrackingConfirmationOpen(false)}
        size="md"
      >
        <div className="space-y-4 text-sm text-slate-700">
          <p>A Judit consultará este processo todos os dias às 02:00, incluindo anexos. Isso pode gerar cobranças recorrentes na sua API paga.</p>
          <p className="font-semibold text-red-700">Depois de ativado, o monitoramento não poderá ser desligado. O processo precisará continuar com Judit como fonte e o número CNJ não poderá ser alterado.</p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTrackingConfirmationOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 font-medium"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                setTrackingConfirmationOpen(false);
                void activateTracking();
              }}
              className="rounded-lg bg-amber-700 px-4 py-2 font-semibold text-white hover:bg-amber-800"
            >
              Confirmar ativação permanente
            </button>
          </div>
        </div>
      </AppModal>
    </div>
  );
}

/* ── Multi-select responsáveis ── */

function AssigneePicker({
  lawyers,
  selectedIds,
  onChange,
  inputName = "assigneeIds",
  placeholder = "Selecionar responsáveis…",
}: {
  lawyers: PersonOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  inputName?: string;
  placeholder?: string;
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
        <input key={id} type="hidden" name={inputName} value={id} />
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
          <span className="px-1 text-sm text-slate-400">{placeholder}</span>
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

/* ── External lawyers and representation management ── */

function ExternalLawyersCrud({
  processId,
  parties,
  externalLawyers,
  canManage,
}: {
  processId: string;
  parties: PartyItem[];
  externalLawyers: ExternalLawyerItem[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExternalLawyerItem | null>(null);
  const [selectedPartyIds, setSelectedPartyIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<ExternalLawyerItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function openCreate() {
    setEditing(null);
    setSelectedPartyIds([]);
    setError(null);
    setFormOpen(true);
  }

  function openEdit(lawyer: ExternalLawyerItem) {
    setEditing(lawyer);
    setSelectedPartyIds(lawyer.partyIds);
    setError(null);
    setFormOpen(true);
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.set("partyIdsJson", JSON.stringify(selectedPartyIds));
    setError(null);
    startTransition(async () => {
      try {
        if (editing) await updateExternalLawyer(formData);
        else await createExternalLawyer(formData);
        setFormOpen(false);
        router.refresh();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Não foi possível salvar o advogado externo.");
      }
    });
  }

  function handleDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deleteTarget) return;
    const formData = new FormData(event.currentTarget);
    setError(null);
    startTransition(async () => {
      try {
        await deleteExternalLawyer(formData);
        setDeleteTarget(null);
        router.refresh();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Não foi possível excluir o advogado externo.");
      }
    });
  }

  function toggleParty(partyId: string) {
    setSelectedPartyIds((current) =>
      current.includes(partyId)
        ? current.filter((id) => id !== partyId)
        : [...current, partyId],
    );
  }

  return (
    <>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Advogados externos</h2>
            <p className="mt-1 text-sm text-slate-500">
              Cadastros deste processo, sem conta de usuário ou acesso ao portal.
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="shrink-0 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-600"
            >
              + Adicionar
            </button>
          )}
        </div>
        <div className="divide-y divide-slate-100">
          {externalLawyers.length === 0 ? (
            <p className="px-6 py-5 text-sm text-slate-400">Nenhum advogado externo cadastrado.</p>
          ) : externalLawyers.map((lawyer) => {
            const represented = parties.filter((party) => lawyer.partyIds.includes(party.id ?? ""));
            return (
              <article key={lawyer.id} className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h3 className="font-semibold text-slate-800">{lawyer.name}</h3>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                    {(lawyer.oabNumber || lawyer.oabState) && (
                      <span>OAB{lawyer.oabState ? `/${lawyer.oabState}` : ""}{lawyer.oabNumber ? ` ${lawyer.oabNumber}` : ""}</span>
                    )}
                    {lawyer.document && <span>Documento: {lawyer.document}</span>}
                    {lawyer.email && <span>{lawyer.email}</span>}
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    <span className="font-semibold">Representa: </span>
                    {represented.length > 0 ? represented.map((party) => party.name).join(", ") : "Nenhuma parte vinculada"}
                  </p>
                </div>
                {canManage && (
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(lawyer)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-brand/40 hover:text-brand"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => { setError(null); setDeleteTarget(lawyer); }}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      Excluir
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <AppModal
        open={formOpen}
        onClose={() => { if (!pending) setFormOpen(false); }}
        title={editing ? "Editar advogado externo" : "Adicionar advogado externo"}
      >
        {formOpen && (
          <form onSubmit={handleSave} className="space-y-4">
            <input type="hidden" name="processId" value={processId} />
            {editing && <input type="hidden" name="externalLawyerId" value={editing.id} />}
            <p className="text-xs text-slate-500">
              Este cadastro não cria usuário nem concede acesso ao portal.
            </p>
            <div>
              <label className={labelCls}>Nome *</label>
              <input name="name" required minLength={2} maxLength={300} defaultValue={editing?.name ?? ""} className={inputCls} />
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_100px]">
              <div>
                <label className={labelCls}>Número da OAB</label>
                <input name="oabNumber" maxLength={40} defaultValue={editing?.oabNumber ?? ""} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>UF</label>
                <input name="oabState" maxLength={2} pattern="[A-Za-z]{2}" defaultValue={editing?.oabState ?? ""} className={inputCls} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Documento</label>
                <input name="document" maxLength={80} defaultValue={editing?.document ?? ""} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>E-mail</label>
                <input name="email" type="email" maxLength={320} defaultValue={editing?.email ?? ""} className={inputCls} />
              </div>
            </div>
            <fieldset className="rounded-xl border border-slate-200 p-3">
              <legend className="px-1 text-xs font-semibold text-slate-600">Partes representadas</legend>
              {parties.length === 0 ? (
                <p className="text-xs text-slate-400">Cadastre as partes do processo antes de vinculá-las.</p>
              ) : (
                <div className="max-h-48 space-y-2 overflow-y-auto">
                  {parties.map((party) => (
                    <label key={party.id} className="flex cursor-pointer items-start gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={selectedPartyIds.includes(party.id ?? "")}
                        onChange={() => party.id && toggleParty(party.id)}
                        className="mt-0.5 rounded accent-brand"
                      />
                      <span>{party.name}<span className="ml-1 text-xs text-slate-400">({partyPoleLabel(party.pole)})</span></span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
            {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setFormOpen(false)} disabled={pending} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">
                Cancelar
              </button>
              <button type="submit" disabled={pending} className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                {pending ? "Salvando…" : editing ? "Salvar alterações" : "Adicionar advogado"}
              </button>
            </div>
          </form>
        )}
      </AppModal>

      <AppModal
        open={!!deleteTarget}
        onClose={() => { if (!pending) setDeleteTarget(null); }}
        title="Excluir advogado externo"
      >
        {deleteTarget && (
          <form onSubmit={handleDelete} className="space-y-4">
            <input type="hidden" name="processId" value={processId} />
            <input type="hidden" name="externalLawyerId" value={deleteTarget.id} />
            <p className="text-sm text-slate-600">
              Excluir <strong>{deleteTarget.name}</strong> removerá apenas este cadastro e suas representações. Processo, partes, documentos e responsáveis internos serão mantidos.
            </p>
            {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} disabled={pending} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">
                Cancelar
              </button>
              <button type="submit" disabled={pending} className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                {pending ? "Excluindo…" : "Excluir"}
              </button>
            </div>
          </form>
        )}
      </AppModal>
    </>
  );
}

function partyPoleLabel(pole: string) {
  if (pole === "ACTIVE") return "polo ativo";
  if (pole === "PASSIVE") return "polo passivo";
  if (pole === "THIRD_PARTY") return "terceiro";
  return "outro participante";
}

/* ── Parties display block (read-only) ── */

function PartiesBlock({ label, parties }: { label: string; parties: PartyItem[] }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      {parties.length === 0 ? (
        <p className="mt-0.5 text-sm text-slate-300">—</p>
      ) : (
        <ul className="mt-1 space-y-2">
          {parties.map((p, i) => (
            <li key={p.id ?? i} className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-800">
              <p className="font-medium">{p.name}</p>
              {(p.proceduralRole || p.originalIdentification || p.document || p.email || p.address) && (
                <dl className="mt-1 grid gap-x-3 gap-y-0.5 text-xs text-slate-500 sm:grid-cols-2">
                  {p.proceduralRole && <div><dt className="inline font-semibold">Papel: </dt><dd className="inline">{p.proceduralRole}</dd></div>}
                  {p.originalIdentification && <div><dt className="inline font-semibold">Identificação original: </dt><dd className="inline">{p.originalIdentification}</dd></div>}
                  {p.document && <div><dt className="inline font-semibold">Documento: </dt><dd className="inline">{p.document}</dd></div>}
                  {p.email && <div><dt className="inline font-semibold">E-mail: </dt><dd className="inline break-all">{p.email}</dd></div>}
                  {p.address && <div className="sm:col-span-2"><dt className="inline font-semibold">Endereço: </dt><dd className="inline whitespace-pre-wrap">{p.address}</dd></div>}
                </dl>
              )}
              {(p.internalRepresentations?.length ?? 0) > 0 && (
                <p className="mt-1 text-xs text-slate-600">
                  <span className="font-semibold">Responsáveis internos representantes: </span>
                  {p.internalRepresentations!.map(({ name }) => name).join(", ")}
                </p>
              )}
              {(p.externalRepresentations?.length ?? 0) > 0 && (
                <p className="mt-1 text-xs text-slate-600">
                  <span className="font-semibold">Advogados externos representantes: </span>
                  {p.externalRepresentations!.map(({ name }) => name).join(", ")}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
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
  const [selectedInterestedClientIds, setSelectedInterestedClientIds] = useState<string[]>(
    process.interestedClients.map((c) => c.id)
  );
  const [selectedClientId, setSelectedClientId] = useState(process.clientId ?? "");
  const [providerOverride, setProviderOverride] = useState<"INHERIT" | "DATAJUD" | "JUDIT">(
    process.dataProviderOverride ?? "INHERIT"
  );
  const trackingActive = !!process.juditTrackingId;
  const [trackingRequested, setTrackingRequested] = useState(trackingActive);
  const [trackingConfirmationOpen, setTrackingConfirmationOpen] = useState(false);
  const [pendingFormData, setPendingFormData] = useState<FormData | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [phase, setPhase] = useState(process.phase ?? "");
  const showJudgment = JUDGMENT_PHASES.includes(phase);
  const inheritedProvider =
    clients.find((client) => client.id === selectedClientId)?.processDataProvider ??
    process.defaultDataProvider;
  const effectiveProvider = providerOverride === "INHERIT" ? inheritedProvider : providerOverride;
  const saveProcess = async (fd: FormData) => {
    try {
      const result = await updateProcess(fd);
      if (result.warning) window.alert(result.warning);
      onSubmitted();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Não foi possível salvar o processo.");
    }
  };
  const action = async (fd: FormData) => {
    setErrorMsg(null);
    if (selectedAssigneeIds.length === 0) {
      setErrorMsg("Selecione ao menos um advogado responsável.");
      return;
    }
    if (trackingRequested && !trackingActive) {
      setPendingFormData(fd);
      setTrackingConfirmationOpen(true);
      return;
    }
    await saveProcess(fd);
  };

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={process.id} />
      {errorMsg && (
        <p className="sm:col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {errorMsg}
        </p>
      )}

      {/* Identificação */}
      <div className="sm:col-span-2">
        <label className={labelCls}>Título *</label>
        <input name="title" required minLength={2} defaultValue={process.title} className={inputCls} />
      </div>
      <div>
        <label className={labelCls}>Número (opcional)</label>
        <input name="number" readOnly={trackingActive} defaultValue={process.number ?? ""} className={inputCls} />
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
      <ProcessPartiesEditor
        initial={process.parties}
        clients={clients.map((c) => ({ id: c.id, name: c.name, companyId: "" }))}
        fieldName="partiesJson"
      />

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
      <div className="sm:col-span-2 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
        <label className={labelCls}>Fonte de dados deste processo</label>
        <select
          name={trackingActive ? undefined : "dataProviderOverride"}
          disabled={trackingActive}
          value={providerOverride}
          onChange={(event) => {
            const nextOverride = event.target.value as "INHERIT" | "DATAJUD" | "JUDIT";
            setProviderOverride(nextOverride);
            if ((nextOverride === "INHERIT" ? inheritedProvider : nextOverride) !== "JUDIT") {
              setTrackingRequested(false);
            }
          }}
          className={inputCls}
        >
          <option value="INHERIT">Herdar do cliente / escritório</option>
          <option value="DATAJUD">DataJud (CNJ) somente neste processo</option>
          <option value="JUDIT">Judit somente neste processo</option>
        </select>
        <p className="mt-1 text-xs text-slate-600">
          Fonte que será consultada: <strong>{effectiveProvider === "JUDIT" ? "Judit" : "DataJud"}</strong>.
          {trackingActive
            ? " O monitoramento permanente está ativo; não é possível mudar a fonte."
            : " Alterar a fonte pode iniciar uma sincronização única; não ativa consultas recorrentes."}
        </p>
      </div>
      {trackingActive && <input type="hidden" name="dataProviderOverride" value={providerOverride} />}
      {effectiveProvider === "JUDIT" && (
        <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
          {trackingActive ? (
            <>
              <input type="hidden" name="juditTrackingRequested" value="on" />
              <p className="text-sm font-semibold text-amber-900">Monitoramento Judit permanente ativo</p>
              <p className="mt-1 text-xs text-amber-800">Não pode ser desativado. O número e a fonte ficam bloqueados para preservar a assinatura.</p>
            </>
          ) : (
            <>
              <label className="flex cursor-pointer items-start gap-2.5 text-sm font-medium text-amber-900">
                <input
                  type="checkbox"
                  name="juditTrackingRequested"
                  checked={trackingRequested}
                  onChange={(event) => setTrackingRequested(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-amber-700"
                />
                <span>Ativar monitoramento diário da Judit para este processo</span>
              </label>
              <p className="mt-1 pl-6 text-xs text-amber-800">A ativação exige confirmação e será permanente; pode gerar cobranças recorrentes.</p>
            </>
          )}
        </div>
      )}
      <div>
        <label className={labelCls}>
          Outros Interessados{" "}
          {selectedInterestedClientIds.length > 0 && (
            <span className="ml-1 rounded-full bg-slate-400 px-1.5 py-0.5 text-[9px] font-bold text-white">
              {selectedInterestedClientIds.length}
            </span>
          )}
        </label>
        <AssigneePicker
          lawyers={clients.filter((c) => c.id !== selectedClientId)}
          selectedIds={selectedInterestedClientIds}
          onChange={setSelectedInterestedClientIds}
          inputName="interestedClientIds"
          placeholder="Adicionar outros clientes interessados…"
        />
      </div>
      <div>
        <label className={labelCls}>
          Advogados responsáveis *{" "}
          {selectedAssigneeIds.length > 0 && (
            <span className="ml-1 rounded-full bg-brand px-1.5 py-0.5 text-[9px] font-bold text-white">
              {selectedAssigneeIds.length}
            </span>
          )}
        </label>
        <AssigneePicker
          lawyers={lawyers}
          selectedIds={selectedAssigneeIds}
          onChange={setSelectedAssigneeIds}
        />
        <p className="mt-1 text-[11px] text-slate-500">
          Consultas autenticadas ao PJe usam somente a credencial do usuário que as solicitar.
        </p>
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
          <input type="hidden" name="caseValueVisible" value="false" />
          <input
            type="checkbox"
            name="caseValueVisible"
            value="true"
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

      <ProcessJudicialFields value={process.judicialData} />

      <SectionDivider title="Audiências judiciais" />
      <ProcessHearingsEditor initial={process.hearings} />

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
      <AppModal
        open={trackingConfirmationOpen}
        title="Ativar monitoramento Judit permanente?"
        onClose={() => {
          setTrackingConfirmationOpen(false);
          setPendingFormData(null);
        }}
        size="md"
      >
        <div className="space-y-4 text-sm text-slate-700">
          <p>A Judit fará consultas diárias deste processo, incluindo anexos, e isso pode gerar cobranças recorrentes na sua API paga.</p>
          <p className="font-semibold text-red-700">Depois de ativado, o monitoramento não poderá ser desligado. O número CNJ e a fonte Judit ficarão bloqueados.</p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setTrackingConfirmationOpen(false);
                setPendingFormData(null);
              }}
              className="rounded-lg border border-slate-200 px-4 py-2 font-medium"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                const fd = pendingFormData;
                setTrackingConfirmationOpen(false);
                setPendingFormData(null);
                if (fd) void saveProcess(fd);
              }}
              className="rounded-lg bg-amber-700 px-4 py-2 font-semibold text-white hover:bg-amber-800"
            >
              Confirmar ativação permanente
            </button>
          </div>
        </div>
      </AppModal>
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

function DetailSectionHeading({ title }: { title: string }) {
  return (
    <div className="sm:col-span-2 border-b border-slate-100 pb-2 pt-3">
      <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
    </div>
  );
}

function nullableBooleanLabel(value: boolean | null) {
  return value === null ? "Não informado" : value ? "Sim" : "Não";
}

function formatOptionalDate(value: string | null) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

function shouldHideProviderMetadata(label: string) {
  const normalized = label
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const collectionMetadata = [
    "url de captura",
    "situacao da coleta",
    "contagem da extracao",
    "completude",
    "capture url",
    "collection status",
    "extraction count",
    "completeness",
  ];
  const structuredCourtFields = [
    "tribunal",
    "court",
    "jurisdicao",
    "jurisdiction",
    "instancia",
    "grau",
    "instancia grau",
    "court instance",
    "classe",
    "class",
    "descricao da classe",
    "class description",
    "codigo da classe",
    "classe codigo",
    "class code",
    "abreviacao da classe",
    "classe abreviada",
    "class abbreviation",
    "assunto",
    "assuntos",
    "subject",
    "subjects",
    "autuacao",
    "data de autuacao",
    "autuation date",
    "ajuizamento",
    "data de ajuizamento",
    "filing date",
    "distribuicao",
    "data da distribuicao",
    "data de distribuicao",
    "distribuido em",
    "distribuicao original",
    "original distribution",
    "ultima distribuicao",
    "data da ultima distribuicao",
    "last distribution",
    "ultimo movimento",
    "data do ultimo movimento",
    "ultima movimentacao",
    "last movement date",
    "texto do ultimo movimento",
    "last movement",
    "orgao julgador",
    "orgao judicial",
    "judicial body",
    "court body",
    "nivel de sigilo",
    "segredo de justica",
    "juizo 100 digital",
    "justica gratuita",
    "tutela",
    "liminar",
    "cargo judicial",
    "competencia",
    "relator",
    "orgao colegiado",
    "processo de referencia",
    "referencia",
  ];
  return collectionMetadata.some((term) => normalized.includes(term))
    || structuredCourtFields.includes(normalized);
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

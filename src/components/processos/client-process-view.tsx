"use client";

import { useState } from "react";
import { StepDetailModal, type StepDocumentItem } from "@/components/processos/step-detail-modal";

export type ClientStepItem = {
  id: string;
  title: string;
  description: string | null;
  occurredAt: string;
  visibleToClient: boolean;
  sortOrder: number;
  documents: StepDocumentItem[];
};

export type ClientProcessItem = {
  id: string;
  title: string;
  number: string | null;
  status: string;
  assigneeNames: string[];
  createdAt: string;
  caseValue: number | null;
  phase: string | null;
  legalArea: string | null;
  tribunal: string | null;
  vara: string | null;
  steps: ClientStepItem[];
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

const PHASE_LABELS: Record<string, string> = {
  CONHECIMENTO: "Conhecimento",
  INSTRUCAO: "Instrução",
  CUMPRIMENTO: "Cumprimento",
  EXECUCAO: "Execução",
};

const LEGAL_AREA_LABELS: Record<string, string> = {
  CIVIL: "Cível",
  CRIMINAL: "Criminal / Penal",
  TRABALHISTA: "Trabalhista",
  TRIBUTARIO: "Tributário / Fiscal",
  FAMILIA: "Família e Sucessões",
  EMPRESARIAL: "Empresarial / Societário",
  ADMINISTRATIVO: "Administrativo",
  AMBIENTAL: "Ambiental",
  IMOBILIARIO: "Imobiliário",
  PREVIDENCIARIO: "Previdenciário",
  CONSUMIDOR: "Consumidor",
  DIGITAL: "Digital / Tecnologia",
};

function fmtBRL(value: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

export function ClientProcessView({ processes }: { processes: ClientProcessItem[] }) {
  const [openStep, setOpenStep] = useState<ClientStepItem | null>(null);

  if (processes.length === 0) {
    return (
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col items-center gap-3 py-20 text-center">
          <ProcessEmptyIcon />
          <p className="text-base font-semibold text-slate-700">Nenhum processo encontrado</p>
          <p className="max-w-xs text-sm text-slate-400">
            Você ainda não possui nenhum processo vinculado. Entre em contato com seu escritório para mais informações.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {processes.map((proc) => (
        <div key={proc.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {/* Header */}
          <div className="border-b border-slate-100 px-6 py-5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">{proc.title}</h2>
              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_COLORS[proc.status] ?? "bg-slate-100 text-slate-600"}`}>
                {STATUS_LABELS[proc.status] ?? proc.status}
              </span>
            </div>
            {proc.number && (
              <p className="mt-1 font-mono text-sm text-slate-500">Nº {proc.number}</p>
            )}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
              <span>Aberto em {new Date(proc.createdAt).toLocaleDateString("pt-BR")}</span>
              {proc.assigneeNames.length > 0 && (
                <span>Responsável: {proc.assigneeNames.join(", ")}</span>
              )}
              {proc.legalArea && <span>{LEGAL_AREA_LABELS[proc.legalArea] ?? proc.legalArea}</span>}
              {proc.phase && <span>Fase: {PHASE_LABELS[proc.phase] ?? proc.phase}</span>}
              {(proc.tribunal || proc.vara) && (
                <span>{[proc.tribunal, proc.vara].filter(Boolean).join(" · ")}</span>
              )}
              {proc.caseValue !== null && proc.caseValue !== undefined && (
                <span>Valor da causa: {fmtBRL(proc.caseValue)}</span>
              )}
            </div>
          </div>

          {/* Timeline */}
          <div className="px-6 py-5">
            <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Movimentações
            </p>

            {proc.steps.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-slate-200 py-8 text-center">
                <p className="text-sm text-slate-400">Nenhuma atualização disponível no momento</p>
              </div>
            ) : (
              <ol className="relative border-l border-slate-200 pl-6 space-y-5">
                {proc.steps.map((step) => (
                  <li key={step.id} className="relative">
                    <span className="absolute -left-[25px] flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-brand ring-1 ring-brand/30" />
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setOpenStep(step)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenStep(step); } }}
                      className="cursor-pointer rounded-xl bg-slate-50 p-4 transition hover:bg-white hover:shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-800">{step.title}</p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {new Date(step.occurredAt).toLocaleDateString("pt-BR", {
                              day: "2-digit",
                              month: "long",
                              year: "numeric",
                            })}
                          </p>
                          {step.description && (
                            <p className="mt-2 text-sm text-slate-600 whitespace-pre-wrap">{step.description}</p>
                          )}
                        </div>
                        {step.documents.length > 0 && (
                          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600" title={`${step.documents.length} documento(s)`}>
                            📎 {step.documents.length}
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      ))}

      <StepDetailModal
        open={!!openStep}
        onClose={() => setOpenStep(null)}
        step={openStep ? { ...openStep, source: "MANUAL" } : null}
        canUpload={false}
      />
    </div>
  );
}

function ProcessEmptyIcon() {
  return (
    <svg className="h-12 w-12 text-slate-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round">
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
      <path d="M9 12h6M9 16h4" />
    </svg>
  );
}

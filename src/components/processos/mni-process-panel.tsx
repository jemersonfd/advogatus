"use client";

import { useActionState, useEffect, useState } from "react";
import {
  requestMniFullConsult,
  submitMniPetition,
  attachMniDocument,
  fetchMniIntimations,
  acknowledgeMniIntimation,
  markMniIntimationRead,
  type MniActionState,
} from "@/app/actions/mni";
import {
  MNI_OPERATION_LABELS,
  MNI_STATUS_COLORS,
  MNI_STATUS_LABELS,
  type MniOperationStatus,
  type MniOperationType,
} from "@/lib/mni";

export type MniIntimationItem = {
  id: string;
  subject: string;
  receivedAt: string;
  dueAt: string | null;
  readAt: string | null;
  acknowledgedAt: string | null;
  status: string;
};

export type MniOperationItem = {
  id: string;
  type: string;
  status: string;
  message: string | null;
  createdAt: string;
  performedByName: string | null;
};

type Props = {
  processId: string;
  hasCnj: boolean;
  tribunalAlias: string | null;
  tribunalLabel: string | null;
  hasCredential: boolean;
  canEdit: boolean;
  intimations: MniIntimationItem[];
  operations: MniOperationItem[];
};

const PETITION_TYPES = [
  "Petição inicial",
  "Petição intermediária",
  "Manifestação",
  "Recurso",
  "Embargos de declaração",
  "Cumprimento de sentença",
  "Contestação",
  "Réplica",
  "Razões finais",
  "Outros",
];

const DOC_TYPES = [
  "Procuração",
  "Documento pessoal",
  "Comprovante de endereço",
  "Prova documental",
  "Laudo",
  "Contrato",
  "Decisão",
  "Outros",
];

export function MniProcessPanel({
  processId,
  hasCnj,
  tribunalAlias,
  tribunalLabel,
  hasCredential,
  canEdit,
  intimations,
  operations,
}: Props) {
  const [openModal, setOpenModal] = useState<null | "petition" | "attach">(null);
  const blockedReason = !hasCnj
    ? "Adicione um número CNJ válido a este processo para usar o MNI."
    : !tribunalAlias
    ? "Tribunal não identificado a partir do número CNJ."
    : !hasCredential
    ? `Cadastre uma credencial MNI para ${tribunalAlias?.toUpperCase()} em Configurações → Integração PJe.`
    : null;

  const pendingIntimations = intimations.filter((i) => i.status === "PENDING").length;

  return (
    <div className="overflow-hidden rounded-2xl border border-emerald-100 bg-emerald-50/30 shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-emerald-100/70 px-6 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
            </span>
            <h2 className="text-base font-semibold text-slate-900">MNI — Peticionamento e consulta autenticada</h2>
            {pendingIntimations > 0 && (
              <span className="inline-flex items-center rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                {pendingIntimations} intimação(ões) pendente(s)
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {tribunalLabel ?? tribunalAlias?.toUpperCase() ?? "Tribunal não identificado"}
            {" · "}Modelo Nacional de Interoperabilidade (Resolução CNJ 185/2013)
          </p>
        </div>
      </div>

      {/* Status / blocker */}
      {blockedReason && (
        <div className="border-b border-emerald-100/70 bg-amber-50 px-6 py-3 text-xs text-amber-800">
          <strong className="mr-1">Pré-requisito:</strong>
          {blockedReason}
        </div>
      )}

      {/* Action buttons */}
      {canEdit && (
        <div className="flex flex-wrap gap-2 border-b border-emerald-100/70 px-6 py-3">
          <ConsultButton processId={processId} disabled={!!blockedReason} />
          <button
            type="button"
            onClick={() => setOpenModal("petition")}
            disabled={!!blockedReason}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
          >
            <PenIcon /> Nova petição
          </button>
          <button
            type="button"
            onClick={() => setOpenModal("attach")}
            disabled={!!blockedReason}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50"
          >
            <PaperclipIcon /> Juntar documento
          </button>
          <form action={fetchMniIntimations}>
            <input type="hidden" name="processId" value={processId} />
            <button
              type="submit"
              disabled={!!blockedReason}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50"
            >
              <RefreshIcon /> Atualizar intimações
            </button>
          </form>
        </div>
      )}

      {/* Intimations */}
      <div className="border-b border-emerald-100/70 px-6 py-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Intimações</h3>
        {intimations.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            Nenhuma intimação eletrônica recebida via MNI ainda.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {intimations.map((it) => (
              <IntimationRow key={it.id} intimation={it} canEdit={canEdit} />
            ))}
          </ul>
        )}
      </div>

      {/* Operation history */}
      <div className="px-6 py-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Histórico de operações MNI
        </h3>
        {operations.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Nenhuma operação registrada.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {operations.map((op) => (
              <li key={op.id} className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-800">
                    {MNI_OPERATION_LABELS[op.type as MniOperationType] ?? op.type}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${MNI_STATUS_COLORS[op.status as MniOperationStatus] ?? "bg-slate-100 text-slate-600"}`}
                  >
                    {MNI_STATUS_LABELS[op.status as MniOperationStatus] ?? op.status}
                  </span>
                  <span className="ml-auto text-[11px] text-slate-400">
                    {new Date(op.createdAt).toLocaleString("pt-BR", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {op.performedByName ? ` · ${op.performedByName}` : ""}
                  </span>
                </div>
                {op.message && (
                  <p className="mt-1 text-xs text-slate-600">{op.message}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {openModal === "petition" && (
        <PetitionModal processId={processId} onClose={() => setOpenModal(null)} />
      )}
      {openModal === "attach" && (
        <AttachModal processId={processId} onClose={() => setOpenModal(null)} />
      )}
    </div>
  );
}

function ConsultButton({ processId, disabled }: { processId: string; disabled: boolean }) {
  const [state, formAction, pending] = useActionState(
    requestMniFullConsult,
    undefined as MniActionState | undefined
  );
  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="processId" value={processId} />
      <button
        type="submit"
        disabled={disabled || pending}
        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-50"
      >
        <SearchIcon /> {pending ? "Solicitando…" : "Consultar processo completo"}
      </button>
      {state?.error && <span className="text-xs text-rose-600">{state.error}</span>}
      {state?.queued && <span className="text-xs text-emerald-700">Solicitação enfileirada.</span>}
    </form>
  );
}

function IntimationRow({
  intimation,
  canEdit,
}: {
  intimation: MniIntimationItem;
  canEdit: boolean;
}) {
  const statusLabel: Record<string, string> = {
    PENDING: "Não lida",
    READ: "Lida",
    ACKNOWLEDGED: "Ciente",
    EXPIRED: "Vencida",
  };
  const statusColor: Record<string, string> = {
    PENDING: "bg-rose-50 text-rose-700",
    READ: "bg-amber-50 text-amber-700",
    ACKNOWLEDGED: "bg-emerald-50 text-emerald-700",
    EXPIRED: "bg-slate-100 text-slate-600",
  };
  return (
    <li className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-semibold text-slate-800">{intimation.subject}</p>
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusColor[intimation.status] ?? "bg-slate-100 text-slate-600"}`}
          >
            {statusLabel[intimation.status] ?? intimation.status}
          </span>
        </div>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Recebida em{" "}
          {new Date(intimation.receivedAt).toLocaleDateString("pt-BR")}
          {intimation.dueAt && (
            <> · Prazo: {new Date(intimation.dueAt).toLocaleDateString("pt-BR")}</>
          )}
        </p>
      </div>
      {canEdit && intimation.status !== "ACKNOWLEDGED" && (
        <div className="flex gap-2">
          {intimation.status === "PENDING" && (
            <form action={markMniIntimationRead}>
              <input type="hidden" name="intimationId" value={intimation.id} />
              <button
                type="submit"
                className="rounded-lg border border-amber-300 px-2.5 py-1 text-[11px] font-semibold text-amber-700 transition hover:bg-amber-50"
              >
                Marcar como lida
              </button>
            </form>
          )}
          <form action={acknowledgeMniIntimation}>
            <input type="hidden" name="intimationId" value={intimation.id} />
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-emerald-700"
            >
              Dar ciência
            </button>
          </form>
        </div>
      )}
    </li>
  );
}

function PetitionModal({ processId, onClose }: { processId: string; onClose: () => void }) {
  const [state, formAction, pending] = useActionState(
    submitMniPetition,
    undefined as MniActionState | undefined
  );
  useEffect(() => {
    if (state?.success) {
      const t = setTimeout(onClose, 400);
      return () => clearTimeout(t);
    }
  }, [state?.success, onClose]);
  return (
    <ModalFrame title="Nova petição via MNI" onClose={onClose}>
      <form action={formAction} className="space-y-3">
        <input type="hidden" name="processId" value={processId} />
        <FormField label="Título da petição">
          <input
            name="titulo"
            required
            minLength={3}
            placeholder="ex.: Manifestação sobre laudo pericial"
            className={inputCls}
          />
        </FormField>
        <FormField label="Tipo de petição">
          <select name="tipo" required defaultValue="" className={inputCls}>
            <option value="">Selecione…</option>
            {PETITION_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </FormField>
        <FormField label="Conteúdo">
          <textarea
            name="conteudo"
            required
            minLength={10}
            rows={6}
            placeholder="Texto da petição. Após o handshake do MNI, o conteúdo será convertido em PDF/A e protocolado eletronicamente no tribunal."
            className={inputCls}
          />
        </FormField>
        <FeedbackAndButtons state={state} pending={pending} onClose={onClose} submitLabel="Protocolar" />
      </form>
    </ModalFrame>
  );
}

function AttachModal({ processId, onClose }: { processId: string; onClose: () => void }) {
  const [state, formAction, pending] = useActionState(
    attachMniDocument,
    undefined as MniActionState | undefined
  );
  useEffect(() => {
    if (state?.success) {
      const t = setTimeout(onClose, 400);
      return () => clearTimeout(t);
    }
  }, [state?.success, onClose]);
  return (
    <ModalFrame title="Juntar documento via MNI" onClose={onClose}>
      <form action={formAction} className="space-y-3">
        <input type="hidden" name="processId" value={processId} />
        <FormField label="Nome do arquivo">
          <input
            name="fileName"
            required
            placeholder="ex.: procuracao-cliente.pdf"
            className={inputCls}
          />
        </FormField>
        <FormField label="Tipo de documento">
          <select name="tipoDoc" required defaultValue="" className={inputCls}>
            <option value="">Selecione…</option>
            {DOC_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </FormField>
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
          O upload do binário será solicitado pelo agente de homologação MNI assim que a integração
          for ativada para o seu escritório. Por aqui, registramos a intenção de juntada para que
          ela seja despachada automaticamente.
        </p>
        <FeedbackAndButtons state={state} pending={pending} onClose={onClose} submitLabel="Registrar juntada" />
      </form>
    </ModalFrame>
  );
}

function ModalFrame({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100"
            aria-label="Fechar"
          >
            ✕
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </label>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function FeedbackAndButtons({
  state,
  pending,
  onClose,
  submitLabel,
}: {
  state: MniActionState | undefined;
  pending: boolean;
  onClose: () => void;
  submitLabel: string;
}) {
  return (
    <>
      {state?.error && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{state.error}</p>
      )}
      {state?.queued && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Operação enfileirada com sucesso.
        </p>
      )}
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
        >
          {pending ? "Enviando…" : submitLabel}
        </button>
      </div>
    </>
  );
}

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10";

/* ── Icons ── */
function PenIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 113 3L7 19l-4 1 1-4z" />
    </svg>
  );
}
function PaperclipIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
      <path d="M21 11.5l-9 9a5.5 5.5 0 01-7.78-7.78l9-9a4 4 0 015.66 5.66l-9 9a2.5 2.5 0 01-3.54-3.54l8.5-8.5" />
    </svg>
  );
}
function RefreshIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
      <path d="M21 12a9 9 0 11-3-6.7" />
      <path d="M21 4v5h-5" />
    </svg>
  );
}
function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </svg>
  );
}

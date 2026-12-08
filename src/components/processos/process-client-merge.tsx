"use client";

import { runProcessMergeBatch } from "@/app/actions/process-client-merge";
import { AppModal } from "@/components/ui/app-modal";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type CompanyChoice = { id: string; name: string };

type ProcessClientMergeProps = {
  open: boolean;
  onClose: () => void;
  companies: CompanyChoice[];
  canSelectCompany: boolean;
  defaultCompanyId: string | null;
};

type MergeBatchResult = {
  processed: number;
  phasesAssigned: number;
  clientsLinked: number;
  phasesPreserved: number;
  phasesUnknown: number;
  ambiguousClients: number;
  nextCursor: string | null;
  done: boolean;
};

type MergeTotals = Omit<MergeBatchResult, "nextCursor" | "done">;

const EMPTY_TOTALS: MergeTotals = {
  processed: 0,
  phasesAssigned: 0,
  clientsLinked: 0,
  phasesPreserved: 0,
  phasesUnknown: 0,
  ambiguousClients: 0,
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Não foi possível concluir a operação. Tente novamente.";
}

function addBatch(totals: MergeTotals, batch: MergeBatchResult): MergeTotals {
  return {
    processed: totals.processed + batch.processed,
    phasesAssigned: totals.phasesAssigned + batch.phasesAssigned,
    clientsLinked: totals.clientsLinked + batch.clientsLinked,
    phasesPreserved: totals.phasesPreserved + batch.phasesPreserved,
    phasesUnknown: totals.phasesUnknown + batch.phasesUnknown,
    ambiguousClients: totals.ambiguousClients + batch.ambiguousClients,
  };
}

export function ProcessClientMerge({
  open,
  onClose,
  companies,
  canSelectCompany,
  defaultCompanyId,
}: ProcessClientMergeProps) {
  const router = useRouter();
  const [selectedCompanyId, setSelectedCompanyId] = useState(defaultCompanyId ?? "");
  const [totals, setTotals] = useState<MergeTotals>(EMPTY_TOTALS);
  const [running, setRunning] = useState(false);
  const [complete, setComplete] = useState(false);
  const [runError, setRunError] = useState("");
  const [currentCursor, setCurrentCursor] = useState<string | null>(null);

  const openingRef = useRef(false);
  const runStartedRef = useRef(false);
  const runningRef = useRef(false);
  const activeCompanyRef = useRef("");
  const cursorRef = useRef<string | null>(null);

  const canChooseCompany = canSelectCompany || !defaultCompanyId;
  const hasCompanyOptions = companies.length > 0;

  async function executeBatches(companyId: string, initialCursor: string | null, isNewRun: boolean) {
    if (runningRef.current || !companyId) return;
    if (isNewRun) {
      if (runStartedRef.current) return;
      runStartedRef.current = true;
      activeCompanyRef.current = companyId;
      cursorRef.current = null;
      setTotals(EMPTY_TOTALS);
      setCurrentCursor(null);
      setComplete(false);
    }

    runningRef.current = true;
    setRunning(true);
    setRunError("");
    let cursor = initialCursor;

    while (true) {
      try {
        const batch = await runProcessMergeBatch({
          companyId,
          ...(cursor ? { afterId: cursor } : {}),
        }) as MergeBatchResult;

        setTotals((current) => addBatch(current, batch));
        cursor = batch.nextCursor;
        cursorRef.current = cursor;
        setCurrentCursor(cursor);

        if (batch.done) {
          setComplete(true);
          runningRef.current = false;
          setRunning(false);
          router.refresh();
          return;
        }
      } catch (error) {
        cursorRef.current = cursor;
        setRunError(errorMessage(error));
        runningRef.current = false;
        setRunning(false);
        return;
      }
    }
  }

  useEffect(() => {
    if (!open) {
      openingRef.current = false;
      return;
    }
    if (openingRef.current) return;

    openingRef.current = true;
    runStartedRef.current = false;
    runningRef.current = false;
    activeCompanyRef.current = "";
    cursorRef.current = null;
    setSelectedCompanyId(defaultCompanyId ?? "");
    setTotals(EMPTY_TOTALS);
    setRunning(false);
    setComplete(false);
    setRunError("");
    setCurrentCursor(null);

    if (defaultCompanyId) {
      void executeBatches(defaultCompanyId, null, true);
    }
  }, [open, defaultCompanyId]);

  function selectCompany(companyId: string) {
    if (runningRef.current || runStartedRef.current) return;
    setSelectedCompanyId(companyId);
    if (companyId) void executeBatches(companyId, null, true);
  }

  function retryFailedBatch() {
    if (!runError || runningRef.current || !activeCompanyRef.current) return;
    void executeBatches(activeCompanyRef.current, cursorRef.current, false);
  }

  function close() {
    if (runningRef.current) return;
    onClose();
  }

  return (
    <AppModal open={open} onClose={close} title="Atualizar clientes e fases" size="2xl">
      <div className="space-y-5">
        <div className="rounded-xl border border-brand/15 bg-brand-50/60 px-4 py-3 dark:border-brand/25 dark:bg-brand/10">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Atualização automática por lotes</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Os vínculos usam correspondências exatas de CPF/CNPJ com representação interna. Fases já preenchidas são preservadas; ambiguidades ficam sem alterações. Nenhuma consulta externa é realizada.
          </p>
        </div>

        {canChooseCompany && (
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Escritório</span>
            <select
              value={selectedCompanyId}
              onChange={(event) => selectCompany(event.target.value)}
              disabled={running || runStartedRef.current || !hasCompanyOptions}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-slate-50 dark:border-darkline dark:bg-darkpanel dark:text-slate-200 dark:disabled:bg-darkbg"
            >
              <option value="">Selecione um escritório para iniciar</option>
              {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
            </select>
            {!hasCompanyOptions && (
              <span className="mt-1.5 block text-xs text-amber-700 dark:text-amber-300">
                Nenhum escritório disponível para sua conta.
              </span>
            )}
          </label>
        )}

        {!selectedCompanyId && (
          <div className="rounded-xl border border-dashed border-slate-300 px-5 py-8 text-center dark:border-darkline">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Escolha um escritório para começar</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">A execução inicia automaticamente após a seleção.</p>
          </div>
        )}

        {!!selectedCompanyId && (
          <>
            <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white/70 px-4 py-3 dark:border-darkline dark:bg-darkbg/60">
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {running ? "Atualização em andamento" : complete ? "Atualização concluída" : runError ? "Execução interrompida" : "Preparando atualização"}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {running
                    ? `Processando em sequência · ${totals.processed} registros concluídos`
                    : complete
                      ? `${totals.processed} registros processados`
                      : runError
                        ? `${totals.processed} registros processados antes da falha`
                        : "Iniciando a execução automática…"}
                </p>
              </div>
              {running && <span aria-hidden="true" className="h-5 w-5 shrink-0 animate-pulse rounded-full border-2 border-brand/25 border-t-brand" />}
              {complete && <CheckIcon />}
            </div>

            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Metric label="Registros processados" value={totals.processed} />
              <Metric label="Clientes vinculados" value={totals.clientsLinked} />
              <Metric label="Fases preenchidas" value={totals.phasesAssigned} />
              <Metric label="Fases preservadas" value={totals.phasesPreserved} />
              <Metric label="Casos ambíguos, sem alteração" value={totals.ambiguousClients} />
              <Metric label="Fases não identificadas" value={totals.phasesUnknown} />
            </dl>

            {running && (
              <p role="status" className="text-center text-xs text-slate-500 dark:text-slate-400">
                Aguarde a conclusão. O fechamento fica desabilitado durante a execução.
                {currentCursor && <span className="sr-only"> Cursor do lote atualizado.</span>}
              </p>
            )}

            {runError && (
              <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 dark:border-rose-900 dark:bg-rose-950/30 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">Não foi possível concluir este lote</p>
                  <p className="mt-1 text-xs leading-relaxed text-rose-700 dark:text-rose-300">{runError} Os resultados anteriores foram mantidos.</p>
                </div>
                <button
                  type="button"
                  onClick={retryFailedBatch}
                  disabled={running}
                  className="shrink-0 rounded-lg border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-800 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-800 dark:text-rose-200 dark:hover:bg-rose-950"
                >
                  Tentar novamente
                </button>
              </div>
            )}

            {complete && (
              <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                Atualização concluída. Os dados da lista foram atualizados.
              </p>
            )}
          </>
        )}
      </div>
    </AppModal>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 dark:border-darkline dark:bg-darkbg/60">
      <dt className="text-[11px] font-medium leading-snug text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-800 dark:text-slate-100">{value}</dd>
    </div>
  );
}

function CheckIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg>;
}

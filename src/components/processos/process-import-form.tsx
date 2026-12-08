"use client";

import {
  commitCourtProcessImportChunk,
  previewCourtProcessCsv,
  validateCourtProcessImportChunk,
} from "@/app/actions/process-court-import";
import type {
  CourtImportGroupResolution,
  CourtImportResponsibleChoice,
} from "@/lib/process-court-import-plan";
import type {
  CourtImportPreviewRow,
  CourtImportReviewGroup,
} from "@/lib/process-court-import-preview";
import type {
  CourtProcessChoice,
  CourtProcessChoiceInput,
  CourtReconciliationRow,
} from "@/lib/process-court-reconciliation-types";
import type { CourtCsvProcess } from "@/lib/process-court-export";
import type { CourtImportRowResult } from "@/lib/process-court-import";
import type { CompanyOption, PersonOption } from "@/components/processos/processes-list";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

const CHUNK_SIZE = 5;

type PreviewResult = Awaited<ReturnType<typeof previewCourtProcessCsv>>;
type GroupChoice = Omit<CourtImportGroupResolution, "applyToAll"> & { applyToAll: boolean };
type ChunkState = { records: CourtCsvProcess[]; readyToken: string };
type RowProgress = { status: "READY" | "ERROR" | "IMPORTED"; message?: string };

function chunksOf<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}

function warningText(code: string): string {
  const labels: Record<string, string> = {
    NAME_HOMONYM: "Há mais de um advogado com nome compatível.",
    OAB_NAME_CONFLICT: "O número da OAB ou o nome diverge do cadastro.",
    OAB_OTHER_UF_NOT_MATCHED: "A UF da OAB não corresponde ao cadastro.",
    OAB_UF_MISSING_NAME_FALLBACK: "Associação pelo nome exato com UF ausente; confira.",
    OAB_UF_MISSING_NAME_REVIEW: "A OAB não informa UF; precisa de confirmação.",
    SOURCE_IDENTITY_CONFLICT: "Identificações conflitantes no próprio arquivo.",
    OFFICE_CONTEXT_REQUIRED: "Não foi possível confirmar o escritório do advogado.",
  };
  return labels[code] ?? code;
}

function formatDocumentVariants(documents: string[]): string {
  if (documents.length === 0) return "";
  return documents.join(", ");
}

export function ProcessImportForm({
  companies,
  canSelectCompany,
  defaultCompanyId,
  onDone,
  onBusyChange,
}: {
  companies: CompanyOption[];
  canSelectCompany: boolean;
  defaultCompanyId: string | null;
  onDone: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const router = useRouter();
  const [companyId, setCompanyId] = useState(defaultCompanyId ?? "");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [groupChoices, setGroupChoices] = useState<Record<string, GroupChoice>>({});
  const [processChoices, setProcessChoices] = useState<Record<number, CourtProcessChoice>>({});
  const [responsibilities, setResponsibilities] = useState<Record<number, string[]>>({});
  const [rowProgress, setRowProgress] = useState<Record<number, RowProgress>>({});
  const [phase, setPhase] = useState<"upload" | "review" | "validating" | "ready" | "importing" | "finished">("upload");
  const [progress, setProgress] = useState<{ label: string; completed: number; total: number } | null>(null);
  const [readyChunks, setReadyChunks] = useState<ChunkState[]>([]);
  const [finalRows, setFinalRows] = useState<CourtImportRowResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const operationRef = useRef(false);
  useEffect(() => {
    onBusyChange?.(reading || phase === "validating" || phase === "importing");
  }, [onBusyChange, phase, reading]);

  const recordsByNumber = useMemo(
    () => new Map(preview?.records.map((record) => [record.rowNumber, record]) ?? []),
    [preview],
  );
  const includedRows = useMemo(() =>
    preview?.rows.filter(({ excludedByCutoff }) => !excludedByCutoff) ?? [],
  [preview]);
  const includedRecords = useMemo(() =>
    (preview?.includedRowNumbers ?? [])
      .map((rowNumber) => recordsByNumber.get(rowNumber))
      .filter((record): record is CourtCsvProcess => Boolean(record)),
  [preview, recordsByNumber]);
  const reconciliationByRow = useMemo(
    () => new Map((preview?.reconciliation.rows ?? []).map((row) => [row.rowNumber, row])),
    [preview],
  );
  const effectiveProcessChoices = useMemo(() => {
    const choices = new Map<number, CourtProcessChoice>();
    for (const row of includedRows) {
      const reconciliation = reconciliationByRow.get(row.rowNumber);
      const choice = processChoices[row.rowNumber] ?? reconciliation?.suggestion;
      if (choice) choices.set(row.rowNumber, choice);
    }
    return choices;
  }, [includedRows, processChoices, reconciliationByRow]);
  const processChoiceCounts = useMemo(() => {
    const counts = { newCases: 0, complements: 0, tramitations: 0, unresolved: 0 };
    for (const row of includedRows) {
      const choice = effectiveProcessChoices.get(row.rowNumber);
      if (!choice) {
        counts.unresolved += 1;
      } else if (choice.action === "NEW") {
        counts.newCases += 1;
      } else if (choice.action === "COMPLEMENT") {
        counts.complements += 1;
      } else if (choice.action === "TRAMITATION") {
        counts.tramitations += 1;
      } else if (choice.relation === "COMPLEMENT") {
        counts.complements += 1;
      } else {
        counts.tramitations += 1;
      }
    }
    return counts;
  }, [effectiveProcessChoices, includedRows]);

  const relevantGroups = useMemo(() => {
    const included = new Set(includedRows.map(({ rowNumber }) => rowNumber));
    return (preview?.groups ?? []).filter((group) =>
      group.affectedRows.some(({ rowNumber }) => included.has(rowNumber)),
    );
  }, [includedRows, preview]);

  const groupsAppliedInternally = useMemo(() => {
    const assigned = new Set<number>();
    for (const group of relevantGroups) {
      const choice = groupChoices[group.groupId];
      if (!choice?.applyToAll || choice.resolution !== "INTERNAL") continue;
      group.affectedRows.forEach(({ rowNumber }) => assigned.add(rowNumber));
    }
    return assigned;
  }, [groupChoices, relevantGroups]);

  const rowsNeedingResponsible = includedRows.filter((row) =>
    row.errors.length === 0 &&
    row.responsibleUserIds.length === 0 &&
    !groupsAppliedInternally.has(row.rowNumber),
  );
  const missingGroupChoices = relevantGroups.filter((group) => !groupChoices[group.groupId]?.applyToAll);
  const resolvedOccurrences = useMemo(() => {
    const counts = new Map<number, { internal: number; external: number }>();
    for (const group of relevantGroups) {
      const choice = groupChoices[group.groupId];
      if (!choice?.applyToAll) continue;
      for (const row of group.affectedRows) {
        const value = counts.get(row.rowNumber) ?? { internal: 0, external: 0 };
        if (choice.resolution === "INTERNAL") value.internal += row.occurrences;
        else value.external += row.occurrences;
        counts.set(row.rowNumber, value);
      }
    }
    return counts;
  }, [groupChoices, relevantGroups]);
  const resolvedInternalCount = [...resolvedOccurrences.values()].reduce((sum, row) => sum + row.internal, 0);
  const resolvedExternalCount = [...resolvedOccurrences.values()].reduce((sum, row) => sum + row.external, 0);
  const previewHasErrors = includedRows.some(({ errors }) => errors.length > 0);
  const canValidate =
    phase === "review" &&
    includedRecords.length > 0 &&
    !previewHasErrors &&
    missingGroupChoices.length === 0 &&
    processChoiceCounts.unresolved === 0 &&
    rowsNeedingResponsible.every((row) => (responsibilities[row.rowNumber]?.length ?? 0) > 0);

  function resetAfterResolutionChange() {
    if (phase === "ready") setPhase("review");
    setReadyChunks([]);
    setRowProgress({});
    setError(null);
  }

  function setGroupChoice(groupId: string, value: string) {
    resetAfterResolutionChange();
    setGroupChoices((current) => {
      const next = { ...current };
      if (!value) {
        delete next[groupId];
      } else if (value === "EXTERNAL") {
        next[groupId] = { groupId, resolution: "EXTERNAL", applyToAll: false };
      } else {
        next[groupId] = { groupId, resolution: "INTERNAL", userId: value, applyToAll: false };
      }
      return next;
    });
  }

  function toggleGroupScope(groupId: string, checked: boolean) {
    resetAfterResolutionChange();
    setGroupChoices((current) => ({
      ...current,
      [groupId]: { ...current[groupId], applyToAll: checked },
    }));
  }

  function toggleResponsible(rowNumber: number, userId: string, checked: boolean) {
    resetAfterResolutionChange();
    setResponsibilities((current) => {
      const nextIds = new Set(current[rowNumber] ?? []);
      if (checked) nextIds.add(userId);
      else nextIds.delete(userId);
      return { ...current, [rowNumber]: [...nextIds] };
    });
  }

  function setProcessChoice(rowNumber: number, choice: CourtProcessChoice | null) {
    const current = effectiveProcessChoices.get(rowNumber) ?? null;
    if (JSON.stringify(current) === JSON.stringify(choice)) return;
    resetAfterResolutionChange();
    const suggestion = reconciliationByRow.get(rowNumber)?.suggestion ?? null;
    setProcessChoices((currentChoices) => {
      const next = { ...currentChoices };
      if (JSON.stringify(suggestion) === JSON.stringify(choice)) {
        delete next[rowNumber];
      } else if (choice) {
        next[rowNumber] = choice;
      } else {
        delete next[rowNumber];
      }
      return next;
    });
  }

  async function handlePreview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (operationRef.current) return;
    operationRef.current = true;
    setReading(true);
    setError(null);
    const formData = new FormData(event.currentTarget);
    if (canSelectCompany) formData.set("companyId", companyId);
    else formData.set("companyId", defaultCompanyId ?? "");
    try {
      const result = await previewCourtProcessCsv(formData);
      setPreview(result);
      setGroupChoices({});
      setProcessChoices({});
      setResponsibilities({});
      setRowProgress({});
      setReadyChunks([]);
      setPhase("review");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível ler o CSV.");
    } finally {
      operationRef.current = false;
      setReading(false);
    }
  }

  async function validateBeforeConfirm() {
    if (!preview || !canValidate || operationRef.current) return;
    operationRef.current = true;
    setPhase("validating");
    setError(null);
    setRowProgress({});
    setProgress({ label: "Validando responsáveis e vínculos no servidor", completed: 0, total: Math.ceil(includedRecords.length / CHUNK_SIZE) });
    const chunks = chunksOf(includedRecords, CHUNK_SIZE);
    const resolvedGroups: CourtImportGroupResolution[] = relevantGroups.flatMap((group) => {
      const choice = groupChoices[group.groupId];
      return choice?.applyToAll
        ? [{
            groupId: group.groupId,
            resolution: choice.resolution,
            ...(choice.resolution === "INTERNAL" ? { userId: choice.userId } : {}),
            applyToAll: true,
          }]
        : [];
    });
    const responsibleChoices: CourtImportResponsibleChoice[] = Object.entries(responsibilities)
      .filter(([, userIds]) => userIds.length > 0)
      .map(([rowNumber, userIds]) => ({ rowNumber: Number(rowNumber), userIds }));
    const rowChoices: CourtProcessChoiceInput[] = includedRows.flatMap((row) => {
      const choice = effectiveProcessChoices.get(row.rowNumber);
      return choice ? [{ rowNumber: row.rowNumber, choice }] : [];
    });

    const ready: ChunkState[] = [];
    const rowStates: Record<number, RowProgress> = {};
    let hasErrors = false;
    for (const [index, records] of chunks.entries()) {
      try {
        const response = await validateCourtProcessImportChunk({
          previewToken: preview.previewToken,
          companyId: preview.companyId,
          records,
          groupResolutions: resolvedGroups,
          responsibilities: responsibleChoices.filter(({ rowNumber }) =>
            records.some((record) => record.rowNumber === rowNumber),
          ),
          processChoices: rowChoices.filter(({ rowNumber }) =>
            records.some((record) => record.rowNumber === rowNumber),
          ),
        });
        for (const row of response.rows) {
          if (row.status === "READY") rowStates[row.rowNumber] = { status: "READY" };
          else {
            rowStates[row.rowNumber] = { status: "ERROR", message: row.error };
            hasErrors = true;
          }
        }
        if (response.readyToken) ready.push({ records, readyToken: response.readyToken });
      } catch (cause) {
        hasErrors = true;
        const message = cause instanceof Error ? cause.message : "Falha na validação.";
        records.forEach(({ rowNumber }) => {
          rowStates[rowNumber] = { status: "ERROR", message };
        });
      }
      setProgress({ label: "Validando responsáveis e vínculos no servidor", completed: index + 1, total: chunks.length });
      setRowProgress({ ...rowStates });
    }
    setProgress(null);
    setRowProgress(rowStates);
    setReadyChunks(ready);
    operationRef.current = false;
    if (hasErrors || ready.length !== chunks.length) {
      setPhase("review");
      setError("Há linhas que ainda precisam de correção ou de uma resolução válida. Nenhum processo foi gravado.");
      return;
    }
    setPhase("ready");
  }

  async function confirmImport(retryFailed = false) {
    if (
      !preview ||
      (!retryFailed && phase !== "ready") ||
      (retryFailed && phase !== "finished") ||
      readyChunks.length === 0 ||
      operationRef.current
    ) return;
    const failedRows = new Set(finalRows.filter(({ status }) => status === "ERROR").map(({ rowNumber }) => rowNumber));
    const selectedChunks = retryFailed
      ? readyChunks.filter(({ records }) => records.some(({ rowNumber }) => failedRows.has(rowNumber)))
      : readyChunks;
    if (selectedChunks.length === 0) return;
    if (!window.confirm(
      retryFailed
        ? "Reenviar os pequenos lotes que tiveram erro? Linhas já confirmadas nesse comando não serão duplicadas."
        : `Confirmar operações de ${processChoiceCounts.newCases} linha(s) para novos casos, ${processChoiceCounts.complements} complemento(s) e ${processChoiceCounts.tramitations} nova(s) tramitação(ões)? Os dados, clientes e acessos já existentes serão preservados.`,
    )) return;

    operationRef.current = true;
    setPhase("importing");
    setError(null);
    setProgress({ label: "Gravando processos em pequenos lotes", completed: 0, total: selectedChunks.length });
    const selectedRowNumbers = new Set(selectedChunks.flatMap(({ records }) => records.map(({ rowNumber }) => rowNumber)));
    const results: CourtImportRowResult[] = retryFailed
      ? finalRows.filter(({ rowNumber }) => !selectedRowNumbers.has(rowNumber))
      : [];
    const rowStates: Record<number, RowProgress> = retryFailed ? { ...rowProgress } : {};
    for (const [index, chunk] of selectedChunks.entries()) {
      try {
        const report = await commitCourtProcessImportChunk({
          readyToken: chunk.readyToken,
          companyId: preview.companyId,
          records: chunk.records,
        });
        results.push(...report.rows);
        for (const row of report.rows) {
          rowStates[row.rowNumber] = row.status === "IMPORTED"
            ? { status: "IMPORTED" }
            : { status: "ERROR", message: row.error };
        }
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : "Falha ao gravar este pequeno lote.";
        chunk.records.forEach(({ rowNumber }) => {
          results.push({ rowNumber, status: "ERROR", error: message });
          rowStates[rowNumber] = { status: "ERROR", message };
        });
      }
      setProgress({ label: "Gravando processos em pequenos lotes", completed: index + 1, total: selectedChunks.length });
      setRowProgress({ ...rowStates });
      setFinalRows([...results]);
    }
    setProgress(null);
    setFinalRows(results);
    setRowProgress(rowStates);
    setPhase("finished");
    operationRef.current = false;
  }

  function finish() {
    router.refresh();
    onDone();
  }

  if (phase === "upload") {
    return (
      <form onSubmit={handlePreview} className="space-y-5">
        {canSelectCompany ? (
          <div>
            <label htmlFor="court-import-company" className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Escritório *
            </label>
            <select
              id="court-import-company"
              name="companyId"
              required
              value={companyId}
              onChange={(event) => setCompanyId(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/10"
            >
              <option value="">Selecione o escritório…</option>
              {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
            </select>
          </div>
        ) : (
          <input type="hidden" name="companyId" value={defaultCompanyId ?? ""} />
        )}

        <div>
          <label htmlFor="court-import-file" className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
            CSV judicial (28 colunas) *
          </label>
          <input
            id="court-import-file"
            name="file"
            type="file"
            accept=".csv,text/csv"
            required
            className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-slate-700"
          />
          <p className="mt-1 text-xs text-slate-500">
            UTF-8, separado por ponto e vírgula. Até 5 MB. A prévia não grava processos nem consulta DataJud/Judit.
          </p>
        </div>

        <div>
          <label htmlFor="court-import-cutoff" className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Data de corte (opcional)
          </label>
          <input
            id="court-import-cutoff"
            name="cutoffDate"
            type="date"
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/10"
          />
          <p className="mt-1 text-xs text-slate-500">
            Exclui processos cuja última movimentação seja anterior ao corte. Processos sem essa data são preservados.
          </p>
        </div>

        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!companyId || reading}
            className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-600 disabled:opacity-50"
          >
            {reading ? "Lendo CSV e preparando a prévia…" : "Gerar prévia"}
          </button>
        </div>
      </form>
    );
  }

  if (!preview) return null;
  const resultCounts = {
    imported: finalRows.filter(({ status }) => status === "IMPORTED").length,
    errors: finalRows.filter(({ status }) => status === "ERROR").length,
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <SummaryCard label="Novos casos" value={processChoiceCounts.newCases} />
        <SummaryCard label="Complementos por linha" value={processChoiceCounts.complements} />
        <SummaryCard label="Novas tramitações" value={processChoiceCounts.tramitations} />
        <SummaryCard label="Revisões pendentes" value={processChoiceCounts.unresolved} />
        <SummaryCard label="Movimentações" value={preview.summary.movements} />
        <SummaryCard label="Audiências" value={preview.summary.hearings} />
        <SummaryCard label="Antes do corte" value={preview.summary.excludedByCutoff} />
        <SummaryCard label="Advogados internos" value={preview.summary.internalLawyerOccurrences + resolvedInternalCount} />
        <SummaryCard label="Advogados externos" value={preview.summary.externalLawyerOccurrences + resolvedExternalCount} />
        <SummaryCard label="Identidades pendentes" value={missingGroupChoices.length} />
        <SummaryCard label="Linhas com erros" value={preview.summary.rowsWithErrors} />
      </div>
      <p className="-mt-3 text-xs text-slate-500">
        Contagens de operações nas linhas incluídas; uma tramitação permanece agrupada ao caso correspondente.
      </p>

      <p className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
        A prévia é somente leitura. O CNJ é reconciliado dentro deste escritório: linhas podem criar um processo, complementar um existente ou abrir uma nova tramitação agrupada. Dados, clientes, documentos e acessos existentes são preservados; nenhuma consulta, monitoramento ou agenda é ativada.
      </p>

      <section className="space-y-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Conferir reconciliação dos processos</h4>
          <p className="mt-1 text-xs text-slate-500">
            As sugestões automáticas estão visíveis para conferência. Quando o destino ou a instância não é seguro, escolha explicitamente uma opção antes de validar.
          </p>
        </div>
        <div className="max-h-[34vh] space-y-2 overflow-y-auto pr-1">
          {includedRows.map((row) => {
            const reconciliation = reconciliationByRow.get(row.rowNumber);
            if (!reconciliation) return (
              <article key={row.rowNumber} className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-sm text-amber-900">
                Linha {row.rowNumber}: informação de reconciliação indisponível. Revise antes de continuar.
              </article>
            );
            return (
              <ReconciliationChoiceCard
                key={row.rowNumber}
                row={reconciliation}
                choice={effectiveProcessChoices.get(row.rowNumber) ?? null}
                isOverride={Boolean(processChoices[row.rowNumber])}
                disabled={phase === "validating" || phase === "importing" || phase === "finished"}
                onChange={(choice) => setProcessChoice(row.rowNumber, choice)}
              />
            );
          })}
        </div>
      </section>

      {relevantGroups.length > 0 && (
        <section className="space-y-3">
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Resolver identidades pendentes</h4>
            <p className="mt-1 text-xs text-slate-500">
              Cada escolha abaixo se aplica apenas após confirmar o alcance marcado. A lista mostra as linhas afetadas e divergências de identificação.
            </p>
          </div>
          {relevantGroups.map((group) => (
            <LawyerGroupCard
              key={group.groupId}
              group={group}
              choice={groupChoices[group.groupId]}
              options={preview.lawyerOptions}
              disabled={phase === "validating" || phase === "importing" || phase === "finished"}
              onChoice={(value) => setGroupChoice(group.groupId, value)}
              onApply={(checked) => toggleGroupScope(group.groupId, checked)}
            />
          ))}
        </section>
      )}

      <section className="space-y-2">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Linhas do arquivo</h4>
        <div className="max-h-[34vh] space-y-2 overflow-y-auto pr-1">
          {preview.rows.map((row) => (
            <ImportRowCard
              key={row.rowNumber}
              row={row}
              resolvedOccurrences={resolvedOccurrences.get(row.rowNumber)}
              reconciliation={reconciliationByRow.get(row.rowNumber)}
              processChoice={effectiveProcessChoices.get(row.rowNumber) ?? null}
              progressState={rowProgress[row.rowNumber]}
              options={preview.lawyerOptions}
              responsibleIds={responsibilities[row.rowNumber] ?? []}
              needsResponsible={
                !row.excludedByCutoff &&
                row.errors.length === 0 &&
                row.responsibleUserIds.length === 0 &&
                !groupsAppliedInternally.has(row.rowNumber)
              }
              disabled={phase === "validating" || phase === "importing" || phase === "finished"}
              onResponsibleChange={(id, checked) => toggleResponsible(row.rowNumber, id, checked)}
            />
          ))}
        </div>
      </section>

      {progress && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-darkline dark:bg-darkpanel">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-slate-700 dark:text-slate-200">{progress.label}</span>
            <span className="shrink-0 font-semibold tabular-nums text-slate-900 dark:text-white">
              {progress.completed}/{progress.total}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-darkline">
            <div
              className="h-full rounded-full bg-brand transition-all"
              style={{ width: `${progress.total ? (progress.completed / progress.total) * 100 : 0}%` }}
            />
          </div>
        </div>
      )}

      {phase === "ready" && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          Todas as linhas incluídas passaram pela validação do servidor. Nenhum processo foi gravado ainda.
        </p>
      )}

      {phase === "finished" && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-darkline dark:bg-darkpanel">
          <p className="font-semibold text-slate-900 dark:text-white">Resultado da confirmação</p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {resultCounts.imported} importados · {resultCounts.errors} com erro. Os resultados por linha estão listados acima.
          </p>
        </div>
      )}

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4 dark:border-darkline">
        <button
          type="button"
          onClick={() => {
            setPreview(null);
            setPhase("upload");
            setError(null);
            setProgress(null);
            setFinalRows([]);
            setRowProgress({});
            setReadyChunks([]);
            setProcessChoices({});
            setGroupChoices({});
            setResponsibilities({});
          }}
          disabled={phase === "validating" || phase === "importing"}
          className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-darkline dark:text-slate-200 dark:hover:bg-darkpanel"
        >
          {phase === "finished" ? "Importar outro arquivo" : "Voltar ao arquivo"}
        </button>
        <div className="flex gap-2">
          {phase === "review" && (
            <button
              type="button"
              onClick={validateBeforeConfirm}
              disabled={!canValidate}
              className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Validar resoluções
            </button>
          )}
          {phase === "ready" && (
            <button
              type="button"
              onClick={() => void confirmImport()}
              className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Confirmar {processChoiceCounts.newCases} novos casos · {processChoiceCounts.complements} complementos · {processChoiceCounts.tramitations} novas tramitações
            </button>
          )}
          {phase === "finished" && (
            <>
              {resultCounts.errors > 0 && (
                <button
                  type="button"
                  onClick={() => void confirmImport(true)}
                  className="rounded-xl border border-amber-300 px-4 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-50"
                >
                  Tentar novamente os lotes com erro
                </button>
              )}
              <button
                type="button"
                onClick={finish}
                className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
              >
                Concluir
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-darkline dark:bg-darkbg">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums text-slate-900 dark:text-white">{value}</div>
    </div>
  );
}

function choiceValue(choice: CourtProcessChoice | null): string {
  if (!choice) return "";
  if (choice.action === "NEW") return "new";
  if (choice.action === "COMPLEMENT") return `complement:${choice.processId}`;
  if (choice.action === "TRAMITATION") return `tramitation:${choice.processId}`;
  return `${choice.relation === "COMPLEMENT" ? "file-complement" : "file-tramitation"}:${choice.rowNumber}`;
}

function choiceLabel(choice: CourtProcessChoice): string {
  if (choice.action === "NEW") return "Criar novo processo";
  if (choice.action === "COMPLEMENT") return "Complementar processo existente";
  if (choice.action === "TRAMITATION") return "Nova tramitação em processo existente";
  return choice.relation === "COMPLEMENT"
    ? `Complementar com a linha ${choice.rowNumber}`
    : `Nova tramitação a partir da linha ${choice.rowNumber}`;
}

function gradeLabel(grade: string | null): string {
  return grade?.trim() || "instância não informada";
}

function relationAllowed(
  relation: "COMPLEMENT" | "TRAMITATION",
  sourceGrade: string | null,
  targetGrade: string | null,
): boolean {
  const source = sourceGrade?.trim() || null;
  const target = targetGrade?.trim() || null;
  if (!source || !target) return true;
  return relation === "COMPLEMENT" ? source === target : source !== target;
}

function ReconciliationChoiceCard({
  row,
  choice,
  isOverride,
  disabled,
  onChange,
}: {
  row: CourtReconciliationRow;
  choice: CourtProcessChoice | null;
  isOverride: boolean;
  disabled: boolean;
  onChange: (choice: CourtProcessChoice | null) => void;
}) {
  const options: CourtProcessChoice[] = [
    ...(row.targets.length === 0 && row.fileTargets.length === 0 ? [{ action: "NEW" as const }] : []),
    ...row.targets.flatMap((target): CourtProcessChoice[] => [
      ...(relationAllowed("COMPLEMENT", row.sourceGrade, target.grade)
        ? [{ action: "COMPLEMENT" as const, processId: target.id }]
        : []),
      ...(relationAllowed("TRAMITATION", row.sourceGrade, target.grade)
        ? [{ action: "TRAMITATION" as const, processId: target.id }]
        : []),
    ]),
    ...row.fileTargets.flatMap((target): CourtProcessChoice[] => [
      ...(relationAllowed("COMPLEMENT", row.sourceGrade, target.grade)
        ? [{ action: "FILE" as const, rowNumber: target.rowNumber, relation: "COMPLEMENT" as const }]
        : []),
      ...(relationAllowed("TRAMITATION", row.sourceGrade, target.grade)
        ? [{ action: "FILE" as const, rowNumber: target.rowNumber, relation: "TRAMITATION" as const }]
        : []),
    ]),
  ];
  const targetLabels = new Map(row.targets.map((target) => [
    target.id,
    `${target.title || "Processo sem título"} · ${gradeLabel(target.grade)} · ${target.movements} movimentações`,
  ]));
  const fileLabels = new Map(row.fileTargets.map((target) => [
    target.rowNumber,
    `linha ${target.rowNumber} · ${target.title || "título não informado"} · ${gradeLabel(target.grade)}`,
  ]));
  const selectedValue = choiceValue(choice);

  return (
    <article className={`rounded-xl border p-3 ${
      choice
        ? "border-slate-200 bg-white dark:border-darkline dark:bg-darkbg"
        : "border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/20"
    }`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Linha {row.rowNumber} · CNJ {row.cnj}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Instância no arquivo: {gradeLabel(row.sourceGrade)}
          </p>
        </div>
        <span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${
          !choice
            ? "bg-amber-100 text-amber-900"
            : isOverride
              ? "bg-sky-100 text-sky-900"
              : "bg-emerald-100 text-emerald-900"
        }`}>
          {!choice ? "Escolha necessária" : isOverride ? "Escolha manual" : "Sugestão automática"}
        </span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{row.reason}</p>
      <label className="mt-3 block text-xs font-semibold text-slate-700 dark:text-slate-200">
        Destino desta linha
        <select
          value={selectedValue}
          onChange={(event) => {
            const next = options.find((option) => choiceValue(option) === event.target.value) ?? null;
            onChange(next);
          }}
          disabled={disabled}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 disabled:opacity-60 dark:border-darkline dark:bg-darkbg dark:text-white"
        >
          <option value="">Selecione uma opção…</option>
          {options.map((option) => {
            const label = option.action === "COMPLEMENT" || option.action === "TRAMITATION"
              ? `${choiceLabel(option)} · ${targetLabels.get(option.processId) ?? `processo ${option.processId}`}`
              : option.action === "FILE"
                ? `${choiceLabel(option)} · ${fileLabels.get(option.rowNumber) ?? "instância não informada"}`
                : choiceLabel(option);
            return <option key={choiceValue(option)} value={choiceValue(option)}>{label}</option>;
          })}
        </select>
      </label>
      {row.targets.length > 0 && (
        <p className="mt-2 text-[11px] text-slate-500">
          {row.targets.length} destino(s) existente(s) no escritório. Instâncias não informadas não são presumidas como iguais.
        </p>
      )}
      {row.fileTargets.length > 0 && (
        <p className="mt-1 text-[11px] text-slate-500">
          Referências ao arquivo apontam somente para linhas anteriores incluídas; confira o grau antes de relacionar.
        </p>
      )}
    </article>
  );
}

function LawyerGroupCard({
  group,
  choice,
  options,
  disabled,
  onChoice,
  onApply,
}: {
  group: CourtImportReviewGroup;
  choice?: GroupChoice;
  options: PreviewResult["lawyerOptions"];
  disabled: boolean;
  onChoice: (value: string) => void;
  onApply: (checked: boolean) => void;
}) {
  const selectedValue = choice?.resolution === "EXTERNAL" ? "EXTERNAL" : choice?.userId ?? "";
  const rowList = group.affectedRows.map(({ rowNumber, processNumber }) =>
    `linha ${rowNumber}${processNumber ? ` · ${processNumber}` : ""}`,
  );
  return (
    <article className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900 dark:bg-amber-950/20">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-semibold text-slate-900 dark:text-white">{group.name}</p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {group.affectedOccurrences} ocorrência(s) em {group.affectedRows.length} linha(s).
          </p>
          <details className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            <summary className="cursor-pointer font-semibold">Conferir linhas e CNJs afetados</summary>
            <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto rounded-lg bg-white/70 p-2 dark:bg-darkbg">
              {rowList.map((label) => <li key={label}>{label}</li>)}
            </ul>
          </details>
          {group.oabVariants.length > 0 && (
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">OAB informada: {group.oabVariants.join(" · ")}</p>
          )}
          {group.documentVariants.length > 0 && (
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {formatDocumentVariants(group.documentVariants)}
            </p>
          )}
          {group.warningCodes.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs text-amber-900 dark:text-amber-200">
              {group.warningCodes.map((code) => <li key={code}>• {warningText(code)}</li>)}
            </ul>
          )}
        </div>
        <div className="w-full shrink-0 sm:max-w-xs">
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Resolver como</label>
          <select
            value={selectedValue}
            onChange={(event) => onChoice(event.target.value)}
            disabled={disabled}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-darkline dark:bg-darkbg dark:text-white"
          >
            <option value="">Selecione uma resolução…</option>
            <option value="EXTERNAL">Advogado externo</option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                Interno · {option.name}{option.oab ? ` · ${option.oab}` : ""}
              </option>
            ))}
          </select>
          <label className="mt-2 flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={Boolean(choice?.applyToAll)}
              onChange={(event) => onApply(event.target.checked)}
              disabled={disabled || !choice}
              className="mt-0.5 accent-brand"
            />
            <span>
              Aplicar esta resolução às {group.affectedOccurrences} ocorrência(s) listadas acima
            </span>
          </label>
        </div>
      </div>
    </article>
  );
}

function ImportRowCard({
  row,
  resolvedOccurrences,
  reconciliation,
  processChoice,
  progressState,
  options,
  responsibleIds,
  needsResponsible,
  disabled,
  onResponsibleChange,
}: {
  row: CourtImportPreviewRow;
  resolvedOccurrences?: { internal: number; external: number };
  reconciliation?: CourtReconciliationRow;
  processChoice: CourtProcessChoice | null;
  progressState?: RowProgress;
  options: PreviewResult["lawyerOptions"];
  responsibleIds: string[];
  needsResponsible: boolean;
  disabled: boolean;
  onResponsibleChange: (id: string, checked: boolean) => void;
}) {
  const statusText = row.excludedByCutoff
    ? "Fora do corte — preservado no relatório, não será criado"
    : progressState?.status === "IMPORTED"
      ? "Importado"
      : progressState?.status === "ERROR"
        ? `Erro: ${progressState.message}`
        : progressState?.status === "READY"
          ? "Validado"
          : row.errors.length > 0
            ? "Precisa de correção no arquivo"
            : "Na prévia";
  return (
    <article className={`rounded-xl border p-3 ${
      row.excludedByCutoff
        ? "border-slate-200 bg-slate-50 dark:border-darkline dark:bg-darkpanel"
        : progressState?.status === "ERROR" || row.errors.length > 0
          ? "border-red-200 bg-red-50/70 dark:border-red-950 dark:bg-red-950/20"
          : "border-slate-200 bg-white dark:border-darkline dark:bg-darkbg"
    }`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Linha {row.rowNumber}{row.processNumber ? ` · ${row.processNumber}` : ""}
          </p>
          <p className="mt-1 truncate text-sm font-semibold text-slate-900 dark:text-white">{row.title || "Sem título"}</p>
        </div>
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{statusText}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
        <span>{row.movements} movimentações</span>
        <span>{row.hearings} audiências</span>
        <span>{row.internalLawyers + (resolvedOccurrences?.internal ?? 0)} internos</span>
        <span>{row.externalLawyers + (resolvedOccurrences?.external ?? 0)} externos</span>
        {row.pendingLawyers - (resolvedOccurrences?.internal ?? 0) - (resolvedOccurrences?.external ?? 0) > 0 && (
          <span className="font-semibold text-amber-800">
            {row.pendingLawyers - (resolvedOccurrences?.internal ?? 0) - (resolvedOccurrences?.external ?? 0)} pendentes
          </span>
        )}
      </div>
      {!row.excludedByCutoff && reconciliation && (
        <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300">
          Reconciliação: {processChoice ? choiceLabel(processChoice) : "revisão necessária"}
        </p>
      )}
      {row.errors.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-red-800 dark:text-red-300">
          {row.errors.map((message, index) => <li key={`${index}:${message}`}>Erro: {message}</li>)}
        </ul>
      )}
      {row.warnings.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-amber-800 dark:text-amber-200">
          {row.warnings.map((message, index) => <li key={`${index}:${message}`}>Aviso: {message}</li>)}
        </ul>
      )}
      {needsResponsible && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-white p-3 dark:border-amber-900 dark:bg-darkbg">
          <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
            Sem correspondência interna segura. Selecione explicitamente ao menos um responsável.
          </p>
          <div className="mt-2 grid gap-1 sm:grid-cols-2">
            {options.map((option) => (
              <label key={option.id} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={responsibleIds.includes(option.id)}
                  onChange={(event) => onResponsibleChange(option.id, event.target.checked)}
                  disabled={disabled}
                  className="mt-0.5 accent-brand"
                />
                <span>{option.name}{option.oab ? ` · ${option.oab}` : ""}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}

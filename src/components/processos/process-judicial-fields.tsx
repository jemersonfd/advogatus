"use client";

import { useState } from "react";
import type { ReactNode } from "react";

export type ProcessSubjectValue = {
  id: string;
  code: string | null;
  description: string;
  sortOrder: number;
};

export type ProcessPriorityValue = {
  id: string;
  code: string | null;
  label: string;
  sortOrder: number;
};

export type ProcessJudicialData = {
  tribunal: string | null;
  vara: string | null;
  jurisdiction: string | null;
  courtInstance: string | null;
  caseClassCode: string | null;
  caseClassDescription: string | null;
  caseClassAbbreviation: string | null;
  judicialBody: string | null;
  confidentialityLevel: number | null;
  autuationAt: string | null;
  filingDate: string | null;
  distributedAt: string | null;
  lastDistributionAt: string | null;
  lastMovementAt: string | null;
  lastMovementText: string | null;
  secretJustice: boolean | null;
  digitalCourt: boolean | null;
  legalAidRequested: boolean | null;
  legalAidGranted: boolean | null;
  tutelaLiminar: boolean | null;
  judicialPosition: string | null;
  competence: string | null;
  rapporteur: string | null;
  collegiateBody: string | null;
  referenceProcessNumber: string | null;
  subjects: ProcessSubjectValue[];
  priorities: ProcessPriorityValue[];
};

type SubjectDraft = { id?: string; key: string; code: string; description: string };
type PriorityDraft = { id?: string; key: string; code: string; label: string };

function draftKey() {
  return `row-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
}

function dateValue(value: string | null | undefined) {
  return value?.slice(0, 10) ?? "";
}

export function ProcessJudicialFields({ value }: {
  value?: ProcessJudicialData;
}) {
  const [subjects, setSubjects] = useState<SubjectDraft[]>(() =>
    (value?.subjects ?? []).map((subject) => ({
      id: subject.id,
      key: subject.id || draftKey(),
      code: subject.code ?? "",
      description: subject.description,
    })),
  );
  const [priorities, setPriorities] = useState<PriorityDraft[]>(() =>
    (value?.priorities ?? []).map((priority) => ({
      id: priority.id,
      key: priority.id || draftKey(),
      code: priority.code ?? "",
      label: priority.label,
    })),
  );

  const subjectsJson = JSON.stringify(subjects.map(({ id, code, description }) => ({
    ...(id ? { id } : {}),
    code,
    description,
  })));
  const prioritiesJson = JSON.stringify(priorities.map(({ id, code, label }) => ({
    ...(id ? { id } : {}),
    code,
    label,
  })));

  return (
    <div className="sm:col-span-2 grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2 border-b border-slate-100 dark:border-darkline pb-2">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Dados judiciais</h2>
        <p className="mt-0.5 text-xs text-slate-500">Informações do processo no tribunal; campos em branco permanecem desconhecidos.</p>
      </div>

      <Field label="Tribunal">
        <input name="tribunal" defaultValue={value?.tribunal ?? ""} maxLength={160} className={inputCls} />
      </Field>
      <Field label="Jurisdição">
        <input name="jurisdiction" defaultValue={value?.jurisdiction ?? ""} maxLength={255} className={inputCls} />
      </Field>
      <Field label="Instância / grau">
        <input name="courtInstance" defaultValue={value?.courtInstance ?? ""} maxLength={80} className={inputCls} placeholder="Ex.: 1º grau, G1" />
      </Field>
      <Field label="Vara">
        <input name="vara" defaultValue={value?.vara ?? ""} maxLength={255} className={inputCls} />
      </Field>

      <Field label="Código da classe">
        <input name="caseClassCode" defaultValue={value?.caseClassCode ?? ""} maxLength={120} className={inputCls} />
      </Field>
      <Field label="Abreviação da classe">
        <input name="caseClassAbbreviation" defaultValue={value?.caseClassAbbreviation ?? ""} maxLength={120} className={inputCls} />
      </Field>
      <Field label="Descrição da classe" span>
        <input name="caseClassDescription" defaultValue={value?.caseClassDescription ?? ""} maxLength={500} className={inputCls} />
      </Field>
      <Field label="Órgão julgador">
        <input name="judicialBody" defaultValue={value?.judicialBody ?? ""} maxLength={255} className={inputCls} />
      </Field>
      <Field label="Nível de sigilo">
        <input
          type="number"
          min={0}
          step={1}
          name="confidentialityLevel"
          defaultValue={value?.confidentialityLevel ?? ""}
          className={inputCls}
        />
      </Field>

      <Field label="Autuação">
        <input type="date" name="autuationAt" defaultValue={dateValue(value?.autuationAt)} className={inputCls} />
      </Field>
      <Field label="Ajuizamento">
        <input type="date" name="filingDate" defaultValue={dateValue(value?.filingDate)} className={inputCls} />
      </Field>
      <Field label="Distribuição original">
        <input type="date" name="distributedAt" defaultValue={dateValue(value?.distributedAt)} className={inputCls} />
      </Field>
      <Field label="Última distribuição">
        <input type="date" name="lastDistributionAt" defaultValue={dateValue(value?.lastDistributionAt)} className={inputCls} />
      </Field>
      <Field label="Data do último movimento">
        <input type="date" name="lastMovementAt" defaultValue={dateValue(value?.lastMovementAt)} className={inputCls} />
      </Field>
      <Field label="Texto do último movimento" span>
        <textarea name="lastMovementText" rows={2} maxLength={4000} defaultValue={value?.lastMovementText ?? ""} className={`${inputCls} resize-y`} />
      </Field>

      <Field label="Segredo de justiça">
        <NullableBooleanSelect name="secretJustice" value={value?.secretJustice ?? null} />
      </Field>
      <Field label="Juízo 100% digital">
        <NullableBooleanSelect name="digitalCourt" value={value?.digitalCourt ?? null} />
      </Field>
      <Field label="Justiça gratuita — pedido">
        <NullableBooleanSelect name="legalAidRequested" value={value?.legalAidRequested ?? null} />
      </Field>
      <Field label="Justiça gratuita — concessão">
        <NullableBooleanSelect name="legalAidGranted" value={value?.legalAidGranted ?? null} />
      </Field>
      <Field label="Tutela / liminar">
        <NullableBooleanSelect name="tutelaLiminar" value={value?.tutelaLiminar ?? null} />
      </Field>

      <Field label="Cargo judicial">
        <input name="judicialPosition" defaultValue={value?.judicialPosition ?? ""} maxLength={255} className={inputCls} />
      </Field>
      <Field label="Competência">
        <input name="competence" defaultValue={value?.competence ?? ""} maxLength={255} className={inputCls} />
      </Field>
      <Field label="Relator">
        <input name="rapporteur" defaultValue={value?.rapporteur ?? ""} maxLength={255} className={inputCls} />
      </Field>
      <Field label="Órgão colegiado">
        <input name="collegiateBody" defaultValue={value?.collegiateBody ?? ""} maxLength={255} className={inputCls} />
      </Field>
      <Field label="Processo de referência">
        <input name="referenceProcessNumber" defaultValue={value?.referenceProcessNumber ?? ""} maxLength={100} className={inputCls} />
      </Field>

      <div className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-darkline bg-white dark:bg-darkpanel p-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Assuntos</h3>
            <p className="mt-0.5 text-[11px] text-slate-400">Adicione todos os assuntos; o código é opcional.</p>
          </div>
          <button
            type="button"
            onClick={() => setSubjects((rows) => [...rows, { key: draftKey(), code: "", description: "" }])}
            className={addButtonCls}
          >
            + Adicionar assunto
          </button>
        </div>
        <input type="hidden" name="subjectsJson" value={subjectsJson} />
        {subjects.length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">Nenhum assunto informado.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {subjects.map((subject, index) => (
              <div key={subject.key} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
                <input
                  aria-label={`Código do assunto ${index + 1}`}
                  value={subject.code}
                  onChange={(event) => setSubjects((rows) => rows.map((row) => row.key === subject.key ? { ...row, code: event.target.value } : row))}
                  placeholder="Código (opcional)"
                  maxLength={120}
                  className={inputCls}
                />
                <input
                  aria-label={`Descrição do assunto ${index + 1}`}
                  value={subject.description}
                  onChange={(event) => setSubjects((rows) => rows.map((row) => row.key === subject.key ? { ...row, description: event.target.value } : row))}
                  placeholder="Descrição do assunto"
                  maxLength={500}
                  className={inputCls}
                />
                <button type="button" onClick={() => setSubjects((rows) => rows.filter((row) => row.key !== subject.key))} className={removeButtonCls}>
                  Remover
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-darkline bg-white dark:bg-darkpanel p-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Prioridades</h3>
            <p className="mt-0.5 text-[11px] text-slate-400">Um processo pode ter várias prioridades.</p>
          </div>
          <button
            type="button"
            onClick={() => setPriorities((rows) => [...rows, { key: draftKey(), code: "", label: "" }])}
            className={addButtonCls}
          >
            + Adicionar prioridade
          </button>
        </div>
        <input type="hidden" name="prioritiesJson" value={prioritiesJson} />
        {priorities.length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">Nenhuma prioridade informada.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {priorities.map((priority, index) => (
              <div key={priority.key} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
                <input
                  aria-label={`Código da prioridade ${index + 1}`}
                  value={priority.code}
                  onChange={(event) => setPriorities((rows) => rows.map((row) => row.key === priority.key ? { ...row, code: event.target.value } : row))}
                  placeholder="Código (opcional)"
                  maxLength={120}
                  className={inputCls}
                />
                <input
                  aria-label={`Descrição da prioridade ${index + 1}`}
                  value={priority.label}
                  onChange={(event) => setPriorities((rows) => rows.map((row) => row.key === priority.key ? { ...row, label: event.target.value } : row))}
                  placeholder="Prioridade"
                  maxLength={500}
                  className={inputCls}
                />
                <button type="button" onClick={() => setPriorities((rows) => rows.filter((row) => row.key !== priority.key))} className={removeButtonCls}>
                  Remover
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, children, span = false }: { label: string; children: ReactNode; span?: boolean }) {
  return (
    <label className={span ? "sm:col-span-2 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400" : "block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"}>
      {label}
      {children}
    </label>
  );
}

function NullableBooleanSelect({ name, value }: { name: string; value: boolean | null }) {
  return (
    <select name={name} defaultValue={value === null ? "" : value ? "true" : "false"} className={inputCls}>
      <option value="">Não informado</option>
      <option value="true">Sim</option>
      <option value="false">Não</option>
    </select>
  );
}

const inputCls = "mt-1 w-full rounded-xl border border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel px-3 py-2.5 text-sm normal-case tracking-normal text-slate-900 dark:text-slate-100 outline-none transition focus:border-brand focus:bg-white dark:focus:bg-darkbg focus:ring-2 focus:ring-brand/10";
const addButtonCls = "shrink-0 rounded-lg border border-brand/20 bg-white dark:bg-darkbg px-2.5 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand-50 dark:hover:bg-brand/10";
const removeButtonCls = "mt-1 rounded-lg px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10";

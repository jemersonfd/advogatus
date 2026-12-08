"use client";

import { useEffect, useRef, useState } from "react";
import {
  formatBrtDateTimeDisplay,
  formatBrtDateTimeInput,
  type ProcessHearingView,
} from "@/lib/process-hearings";

type HearingDraft = {
  key: string;
  id?: string;
  startsAtLocal: string;
  description: string;
  originalText: string;
};

function toDrafts(hearings: ProcessHearingView[]): HearingDraft[] {
  return hearings.map((hearing, index) => ({
    key: hearing.id || `hearing-${index}`,
    id: hearing.id,
    startsAtLocal: formatBrtDateTimeInput(hearing.startsAt),
    description: hearing.description ?? "",
    originalText: hearing.originalText ?? "",
  }));
}

export function ProcessHearingsEditor({
  initial,
  editable = true,
}: {
  initial: ProcessHearingView[];
  editable?: boolean;
}) {
  const [rows, setRows] = useState(() => toDrafts(initial));
  const nextKey = useRef(0);

  useEffect(() => {
    setRows(toDrafts(initial));
  }, [initial]);

  const hiddenValue = JSON.stringify(rows.map(({ key: _key, ...row }) => ({
    ...row,
    startsAtLocal: row.startsAtLocal || null,
    description: row.description || null,
    originalText: row.originalText || null,
  })));

  function updateRow(key: string, update: Partial<HearingDraft>) {
    setRows((current) => current.map((row) => row.key === key ? { ...row, ...update } : row));
  }

  return (
    <div className="sm:col-span-2 space-y-3">
      {editable && <input type="hidden" name="hearingsJson" value={hiddenValue} />}

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 px-4 py-5 text-sm text-slate-500">
          Nenhuma audiência registrada.
        </p>
      ) : (
        <div className="space-y-3">
          {rows.map((row, index) => (
            <fieldset key={row.key} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <legend className="text-sm font-semibold text-slate-800">Audiência {index + 1}</legend>
                {editable && (
                  <button
                    type="button"
                    onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}
                    className="rounded-lg px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    Remover
                  </button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-600">
                  Data e hora (BRT)
                  {editable ? (
                    <input
                      type="datetime-local"
                      value={row.startsAtLocal}
                      onChange={(event) => updateRow(row.key, { startsAtLocal: event.target.value })}
                      className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800"
                    />
                  ) : (
                    <span className="mt-1 block text-sm font-normal text-slate-800">
                      {row.startsAtLocal
                        ? formatBrtDateTimeDisplay(`${row.startsAtLocal}:00-03:00`)
                        : "Não informada"}
                    </span>
                  )}
                </label>

                <label className="block text-xs font-semibold text-slate-600 sm:col-span-2">
                  Descrição
                  {editable ? (
                    <textarea
                      value={row.description}
                      onChange={(event) => updateRow(row.key, { description: event.target.value })}
                      rows={2}
                      maxLength={4000}
                      className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800"
                      placeholder="Descrição da audiência"
                    />
                  ) : (
                    <span className="mt-1 block whitespace-pre-wrap text-sm font-normal text-slate-800">
                      {row.description || "Não informada"}
                    </span>
                  )}
                </label>

                {row.originalText && (
                  <label className="block text-xs font-semibold text-slate-600 sm:col-span-2">
                    Texto original do tribunal
                    {editable ? (
                      <textarea
                        value={row.originalText}
                        readOnly
                        rows={2}
                        className="mt-1 block w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-normal text-slate-600"
                      />
                    ) : (
                      <span className="mt-1 block whitespace-pre-wrap text-sm font-normal text-slate-600">
                        {row.originalText}
                      </span>
                    )}
                  </label>
                )}
              </div>
            </fieldset>
          ))}
        </div>
      )}

      {editable && (
        <button
          type="button"
          onClick={() => {
            const key = `new-hearing-${nextKey.current++}`;
            setRows((current) => [
              ...current,
              { key, startsAtLocal: "", description: "", originalText: "" },
            ]);
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-brand hover:text-brand"
        >
          Adicionar audiência
        </button>
      )}
    </div>
  );
}

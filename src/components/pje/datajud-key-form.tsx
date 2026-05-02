"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import type { DatajudKeyState } from "@/app/actions/pje";

type Company = { id: string; name: string };

type Props = {
  companies: Company[];
  selectedCompanyId: string | null;
  maskedKey: string | null;
  saveAction: (
    prev: DatajudKeyState | undefined,
    formData: FormData
  ) => Promise<DatajudKeyState>;
  canSelectCompany?: boolean;
};

export function DatajudKeyForm({
  companies,
  selectedCompanyId,
  maskedKey,
  saveAction,
  canSelectCompany = true,
}: Props) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    saveAction,
    undefined as DatajudKeyState | undefined
  );
  const [showField, setShowField] = useState(!maskedKey);

  function handleCompanyChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const id = e.target.value;
    router.push(`/dashboard/configuracoes/pje?companyId=${id}`);
  }

  return (
    <form action={formAction} className="space-y-4">
      {canSelectCompany && companies.length > 1 && (
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
            Escritório
          </label>
          <select
            name="companyId"
            defaultValue={selectedCompanyId ?? ""}
            onChange={handleCompanyChange}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {!canSelectCompany && selectedCompanyId && (
        <input type="hidden" name="companyId" value={selectedCompanyId} />
      )}
      {canSelectCompany && companies.length === 1 && selectedCompanyId && (
        <input type="hidden" name="companyId" value={selectedCompanyId} />
      )}

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
          Chave atual
        </label>
        {maskedKey ? (
          <div className="mt-1 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-mono text-slate-700 dark:border-zinc-700 dark:bg-zinc-800/40 dark:text-zinc-200">
            <span>{maskedKey}</span>
            {!showField && (
              <button
                type="button"
                onClick={() => setShowField(true)}
                className="text-xs font-semibold text-brand hover:underline"
              >
                Alterar
              </button>
            )}
          </div>
        ) : (
          <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
            Nenhuma chave salva para este escritório.
          </p>
        )}
      </div>

      {showField && (
        <div>
          <label
            htmlFor="apiKey"
            className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400"
          >
            Nova chave da API DataJud
          </label>
          <input
            id="apiKey"
            name="apiKey"
            type="password"
            autoComplete="off"
            placeholder="Cole aqui a chave pública do CNJ"
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            A chave costuma vir no formato base64. Pode colar com ou sem o
            prefixo &quot;APIKey &quot;.
          </p>
        </div>
      )}

      {state?.error && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
          {state.error}
        </p>
      )}
      {state?.success && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          Chave atualizada com sucesso.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {showField && (
          <button
            type="submit"
            name="action"
            value="save"
            disabled={pending}
            className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-60"
          >
            {pending ? "Salvando…" : "Salvar chave"}
          </button>
        )}
        {maskedKey && (
          <button
            type="submit"
            name="action"
            value="clear"
            disabled={pending}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Remover chave
          </button>
        )}
      </div>
    </form>
  );
}

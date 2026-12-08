"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { removePjeCredential, savePjeCredential, type PjeCredentialState } from "@/app/actions/pje-credentials";

export type PjeCredentialItem = {
  id: string;
  name: string;
  role: string;
  oab: string | null;
  loginHint: string | null;
  status: string | null;
  lastError: string | null;
};

type Props = {
  companies: { id: string; name: string }[];
  selectedCompanyId: string;
  canSelectCompany: boolean;
  credentials: PjeCredentialItem[];
};

const labels: Record<string, string> = { CONFIGURED: "Configurada", INVALID: "Inválida", PENDING: "Pendente" };

export function PjeCredentialsManager({ companies, selectedCompanyId, canSelectCompany, credentials }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState<PjeCredentialItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  return <div className="space-y-4">
    {canSelectCompany && <label className="block text-sm font-medium text-slate-700 dark:text-zinc-200">
      Escritório
      <select value={selectedCompanyId} onChange={(e) => router.push(`/dashboard/configuracoes/credenciais?companyId=${encodeURIComponent(e.target.value)}`)}
        className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-900">
        {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </label>}
    <div className="rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
      A senha informada será enviada diretamente ao Cofre Judit. Ela não é armazenada nem devolvida pela aplicação.
    </div>
    {deleteError && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{deleteError}</p>}
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-zinc-800 dark:border-zinc-700">
      {credentials.map((c) => <li key={c.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-semibold text-slate-900 dark:text-white">{c.name}</p>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            {c.role === "MANAGER" ? "Gestor" : "Advogado"}{c.oab ? ` · OAB ${c.oab}` : ""}
          </p>
          {c.loginHint && <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">Login: {c.loginHint}</p>}
          <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${c.status === "CONFIGURED" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
            {labels[c.status ?? ""] ?? "Não configurada"}
          </span>
          {c.lastError && <p className="mt-1 text-xs text-rose-600">{c.lastError}</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => setEditing(c)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200"> {c.loginHint ? "Atualizar" : "Cadastrar"} </button>
          {c.loginHint && <form action={async (formData) => {
            setDeleteError(null);
            const result = await removePjeCredential(formData);
            if (result.error) setDeleteError(result.error);
            else router.refresh();
          }}>
            <input type="hidden" name="companyId" value={selectedCompanyId} /><input type="hidden" name="userId" value={c.id} />
            <button type="submit" onClick={(e) => { if (!confirm(`Excluir a credencial PJe de ${c.name}?`)) e.preventDefault(); }}
              className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50">Excluir</button>
          </form>}
        </div>
      </li>)}
      {credentials.length === 0 && <li className="px-4 py-8 text-center text-sm text-slate-500">Nenhum advogado disponível neste escritório.</li>}
    </ul>
    {editing && <CredentialModal item={editing} companyId={selectedCompanyId} onClose={() => { setEditing(null); router.refresh(); }} />}
  </div>;
}

function CredentialModal({ item, companyId, onClose }: { item: PjeCredentialItem; companyId: string; onClose: () => void }) {
  const [state, action, pending] = useActionState(savePjeCredential, undefined as PjeCredentialState | undefined);
  useEffect(() => { if (state?.success) { const t = setTimeout(onClose, 250); return () => clearTimeout(t); } }, [state?.success, onClose]);
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="pje-dialog-title">
    <div className="w-full max-w-md rounded-2xl bg-white shadow-xl dark:bg-zinc-900">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-zinc-800">
        <h2 id="pje-dialog-title" className="font-semibold text-slate-900 dark:text-white">{item.loginHint ? "Atualizar credencial" : "Cadastrar credencial"} — {item.name}</h2>
        <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100">✕</button>
      </div>
      <form action={action} className="space-y-4 p-5">
        <input type="hidden" name="companyId" value={companyId} /><input type="hidden" name="userId" value={item.id} />
        <div><label htmlFor="pje-login" className="text-xs font-semibold uppercase tracking-wide text-slate-500">Login CPF/OAB</label>
          <input id="pje-login" name="login" required autoComplete="username" placeholder="CPF ou número da OAB" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-white" /></div>
        <div><label htmlFor="pje-password" className="text-xs font-semibold uppercase tracking-wide text-slate-500">Senha</label>
          <input id="pje-password" name="password" type="password" required autoComplete="new-password" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-white" /></div>
        {state?.error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{state.error}</p>}
        {state?.success && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">Credencial salva.</p>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-zinc-800">
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold dark:border-zinc-700 dark:text-zinc-200">Cancelar</button>
          <button type="submit" disabled={pending} className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{pending ? "Enviando…" : "Salvar no Cofre"}</button>
        </div>
      </form>
    </div>
  </div>;
}
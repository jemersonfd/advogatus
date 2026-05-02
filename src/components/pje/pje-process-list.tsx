"use client";

import { addPjeProcess, deletePjeProcess } from "@/app/actions/pje";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { formatCnj } from "@/lib/datajud";

export type PjeProcessItem = {
  id: string;
  numeroCnj: string;
  tribunalLabel: string;
  classe: string | null;
  orgaoJulgador: string | null;
  grau: string | null;
  status: string;
  companyId: string;
  companyName: string | null;
  clientId: string | null;
  clientName: string | null;
  assignees: { id: string; name: string }[];
  lastSyncedAt: string | null;
  lastSyncError: string | null;
};

type Person = { id: string; name: string; companyId: string | null };
type Company = { id: string; name: string };

export function PjeProcessList({
  processes,
  clients,
  lawyers,
  companies,
  canEdit,
  canSelectCompany,
  defaultCompanyId,
}: {
  processes: PjeProcessItem[];
  clients: Person[];
  lawyers: Person[];
  companies: Company[];
  canEdit: boolean;
  canSelectCompany: boolean;
  defaultCompanyId: string | null;
}) {
  const [openCreate, setOpenCreate] = useState(false);
  const [deleting, setDeleting] = useState<PjeProcessItem | null>(null);
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return processes;
    return processes.filter((p) => {
      return (
        p.numeroCnj.toLowerCase().includes(q.replace(/\D/g, "")) ||
        formatCnj(p.numeroCnj).toLowerCase().includes(q) ||
        (p.classe ?? "").toLowerCase().includes(q) ||
        (p.clientName ?? "").toLowerCase().includes(q) ||
        p.tribunalLabel.toLowerCase().includes(q)
      );
    });
  }, [processes, search]);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 dark:border-zinc-800">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Processos monitorados
          </h2>
          <p className="mt-0.5 text-sm text-slate-400">
            {filtered.length}{" "}
            {filtered.length === 1 ? "processo" : "processos"}
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setOpenCreate(true)}
            className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
          >
            + Novo processo
          </button>
        )}
      </div>

      <div className="border-b border-slate-100 px-5 py-3 dark:border-zinc-800">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por número CNJ, cliente, tribunal…"
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/20 dark:border-zinc-700 dark:bg-zinc-800/40 dark:text-zinc-200"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16 text-center">
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            {processes.length === 0
              ? "Nenhum processo monitorado ainda."
              : "Nenhum resultado para a busca."}
          </p>
          {canEdit && processes.length === 0 && (
            <button
              type="button"
              onClick={() => setOpenCreate(true)}
              className="text-sm font-semibold text-brand hover:underline"
            >
              Cadastrar primeiro processo
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 dark:border-zinc-800">
                <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Número / Tribunal
                </th>
                <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Classe
                </th>
                <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Cliente
                </th>
                <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Última sincronização
                </th>
                <th className="px-6 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr
                  key={p.id}
                  className="group border-b border-slate-50 transition-colors last:border-0 hover:bg-slate-50/70 dark:border-zinc-800/60 dark:hover:bg-zinc-800/40"
                >
                  <td className="px-6 py-3.5">
                    <Link
                      href={`/dashboard/processos-pje/${p.id}`}
                      className="font-mono text-xs text-slate-900 hover:text-brand dark:text-zinc-100"
                    >
                      {formatCnj(p.numeroCnj)}
                    </Link>
                    <p className="mt-0.5 text-[11px] uppercase tracking-wide text-slate-400">
                      {p.tribunalLabel}
                    </p>
                  </td>
                  <td className="px-6 py-3.5 text-slate-600 dark:text-zinc-300">
                    {p.classe ?? <span className="text-slate-300">—</span>}
                  </td>
                  <td className="px-6 py-3.5 text-slate-600 dark:text-zinc-300">
                    {p.clientName ?? (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="px-6 py-3.5 text-xs text-slate-500 dark:text-zinc-400">
                    {p.lastSyncError ? (
                      <span
                        className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-600 dark:bg-rose-500/10 dark:text-rose-300"
                        title={p.lastSyncError}
                      >
                        erro na última sync
                      </span>
                    ) : p.lastSyncedAt ? (
                      new Date(p.lastSyncedAt).toLocaleString("pt-BR", {
                        timeZone: "America/Sao_Paulo",
                      })
                    ) : (
                      <span className="text-slate-300">aguardando</span>
                    )}
                  </td>
                  <td className="px-6 py-3.5">
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        href={`/dashboard/processos-pje/${p.id}`}
                        className="rounded-lg px-2.5 py-1 text-xs font-semibold text-brand transition hover:bg-brand-50"
                      >
                        Abrir
                      </Link>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setDeleting(p)}
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-400 transition hover:bg-red-50 hover:text-red-500"
                        >
                          Excluir
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AppModal
        open={openCreate}
        onClose={() => setOpenCreate(false)}
        title="Novo processo (PJe)"
      >
        <PjeCreateForm
          clients={clients}
          lawyers={lawyers}
          companies={companies}
          canSelectCompany={canSelectCompany}
          defaultCompanyId={defaultCompanyId}
          onSubmitted={() => setOpenCreate(false)}
        />
      </AppModal>

      <ConfirmDeleteModal
        open={!!deleting}
        description={
          deleting
            ? `Deseja remover o processo ${formatCnj(deleting.numeroCnj)} do monitoramento? O histórico de movimentações também será excluído.`
            : ""
        }
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          const fd = new FormData();
          fd.set("id", deleting.id);
          void deletePjeProcess(fd);
          setDeleting(null);
        }}
      />
    </section>
  );
}

function PjeCreateForm({
  clients,
  lawyers,
  companies,
  canSelectCompany,
  defaultCompanyId,
  onSubmitted,
}: {
  clients: Person[];
  lawyers: Person[];
  companies: Company[];
  canSelectCompany: boolean;
  defaultCompanyId: string | null;
  onSubmitted: () => void;
}) {
  const [companyId, setCompanyId] = useState(
    defaultCompanyId ?? companies[0]?.id ?? ""
  );
  const filteredClients = useMemo(
    () => clients.filter((c) => c.companyId === companyId),
    [clients, companyId]
  );
  const filteredLawyers = useMemo(
    () => lawyers.filter((l) => l.companyId === companyId),
    [lawyers, companyId]
  );

  const [state, formAction, pending] = useActionState(
    async (prev: { error?: string; success?: boolean } | undefined, fd: FormData) => {
      const r = await addPjeProcess(prev, fd);
      if (r.success) onSubmitted();
      return r;
    },
    undefined as { error?: string; success?: boolean } | undefined
  );

  return (
    <form action={formAction} className="space-y-4">
      {canSelectCompany && companies.length > 1 && (
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Escritório
          </label>
          <select
            name="companyId"
            value={companyId}
            onChange={(e) => setCompanyId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10"
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {!canSelectCompany && companyId && (
        <input type="hidden" name="companyId" value={companyId} />
      )}
      {canSelectCompany && companies.length === 1 && (
        <input type="hidden" name="companyId" value={companyId} />
      )}

      <div>
        <label
          htmlFor="numero"
          className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
        >
          Número CNJ
        </label>
        <input
          id="numero"
          name="numero"
          required
          placeholder="0000000-00.0000.0.00.0000"
          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10"
        />
        <p className="mt-1 text-xs text-slate-500">
          Aceita com ou sem máscara. O tribunal é detectado automaticamente.
        </p>
      </div>

      <div>
        <label
          htmlFor="clientId"
          className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
        >
          Cliente vinculado (opcional)
        </label>
        <select
          id="clientId"
          name="clientId"
          defaultValue=""
          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10"
        >
          <option value="">— Nenhum —</option>
          {filteredClients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
          Responsáveis (opcional)
        </label>
        <select
          name="assignees"
          multiple
          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10"
          size={Math.min(5, Math.max(3, filteredLawyers.length))}
        >
          {filteredLawyers.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-slate-500">
          Segure Ctrl/Cmd para selecionar múltiplos.
        </p>
      </div>

      {state?.error && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {state.error}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onSubmitted}
          className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
        >
          {pending ? "Cadastrando…" : "Cadastrar e sincronizar"}
        </button>
      </div>
    </form>
  );
}

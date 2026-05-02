"use client";

import { updatePjeProcessLinks, toggleMovementVisibility } from "@/app/actions/pje";
import Link from "next/link";
import { useState, useTransition } from "react";
import { formatCnj } from "@/lib/datajud";
import { useRouter } from "next/navigation";

type Movement = {
  id: string;
  codigo: number | null;
  nome: string;
  dataHora: string;
  visibleToClient: boolean;
};
type Person = { id: string; name: string };

export type PjeProcessFull = {
  id: string;
  numeroCnj: string;
  tribunalLabel: string;
  classe: string | null;
  assuntos: string | null;
  orgaoJulgador: string | null;
  grau: string | null;
  formato: string | null;
  sistema: string | null;
  nivelSigilo: number | null;
  dataAjuizamento: string | null;
  status: string;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  companyId: string;
  companyName: string | null;
  clientId: string | null;
  clientName: string | null;
  assignees: Person[];
  movements: Movement[];
};

export function PjeProcessDetail({
  process,
  clients,
  lawyers,
}: {
  process: PjeProcessFull;
  clients: Person[];
  lawyers: Person[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [syncing, startSync] = useTransition();
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  function handleSync() {
    setSyncMsg(null);
    startSync(async () => {
      try {
        const res = await fetch(`/api/pje/sync/${process.id}`, { method: "POST" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setSyncMsg(data.error ?? "Falha ao sincronizar.");
        } else {
          setSyncMsg(
            data.newMovements > 0
              ? `Sincronização concluída — ${data.newMovements} nova(s) movimentação(ões).`
              : "Sincronização concluída — sem novidades."
          );
          router.refresh();
        }
      } catch (err) {
        setSyncMsg(err instanceof Error ? err.message : "Erro de rede.");
      }
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard/processos-pje"
          className="text-sm font-medium text-slate-500 hover:text-brand"
        >
          ← Processos (PJe)
        </Link>
      </div>

      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              {process.tribunalLabel}
              {process.grau && ` · ${process.grau}`}
              {process.formato && ` · ${process.formato}`}
            </p>
            <h1 className="mt-1 font-mono text-xl font-semibold text-slate-900 dark:text-white">
              {formatCnj(process.numeroCnj)}
            </h1>
            {process.classe && (
              <p className="mt-1 text-sm text-slate-700 dark:text-zinc-300">
                {process.classe}
              </p>
            )}
            {process.assuntos && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                {process.assuntos}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing}
              className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
            >
              {syncing ? "Sincronizando…" : "Sincronizar agora"}
            </button>
            <button
              type="button"
              onClick={() => setEditing((e) => !e)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200"
            >
              {editing ? "Cancelar" : "Editar vínculos"}
            </button>
            {/* Stub Fase 2 (peticionamento via MNI/SOAP + ICP-Brasil) */}
            <button
              type="button"
              disabled
              title="Disponível na Fase 2 da integração PJe (MNI / ICP-Brasil)."
              className="inline-flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-2 text-sm font-semibold text-slate-400 dark:border-zinc-700 dark:text-zinc-500"
            >
              Peticionar via MNI
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:bg-amber-500/20 dark:text-amber-200">
                Em breve
              </span>
            </button>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Field label="Órgão julgador" value={process.orgaoJulgador} />
          <Field label="Sistema" value={process.sistema} />
          <Field
            label="Sigilo"
            value={process.nivelSigilo != null ? String(process.nivelSigilo) : null}
          />
          <Field
            label="Ajuizamento"
            value={
              process.dataAjuizamento
                ? new Date(process.dataAjuizamento).toLocaleDateString("pt-BR")
                : null
            }
          />
          <Field label="Cliente" value={process.clientName} />
          <Field
            label="Responsáveis"
            value={
              process.assignees.length > 0
                ? process.assignees.map((a) => a.name).join(", ")
                : null
            }
          />
          <Field
            label="Última sincronização"
            value={
              process.lastSyncedAt
                ? new Date(process.lastSyncedAt).toLocaleString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                  })
                : "Aguardando primeira execução"
            }
          />
          <Field label="Escritório" value={process.companyName} />
        </dl>

        {process.lastSyncError && (
          <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
            <strong>Última tentativa de sincronização falhou:</strong>{" "}
            {process.lastSyncError}
          </p>
        )}
        {syncMsg && (
          <p className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700 dark:bg-zinc-800/40 dark:text-zinc-200">
            {syncMsg}
          </p>
        )}
      </header>

      {editing && (
        <EditLinksForm
          processId={process.id}
          clients={clients}
          lawyers={lawyers}
          currentClientId={process.clientId}
          currentAssigneeIds={process.assignees.map((a) => a.id)}
          onDone={() => {
            setEditing(false);
            router.refresh();
          }}
        />
      )}

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <header className="border-b border-slate-100 px-6 py-4 dark:border-zinc-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Movimentações
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
            {process.movements.length}{" "}
            {process.movements.length === 1 ? "registro" : "registros"} (mais
            recentes primeiro)
          </p>
        </header>
        {process.movements.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-slate-500 dark:text-zinc-400">
            Nenhuma movimentação ainda. Clique em &quot;Sincronizar agora&quot;
            para buscar.
          </p>
        ) : (
          <ol className="divide-y divide-slate-100 dark:divide-zinc-800">
            {process.movements.map((m) => (
              <li key={m.id} className="flex gap-4 px-6 py-4">
                <div className="w-32 shrink-0 text-xs text-slate-500 dark:text-zinc-400">
                  {new Date(m.dataHora).toLocaleString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                  })}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-800 dark:text-zinc-200">
                    {m.nome}
                  </p>
                  {m.codigo && (
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Código CNJ: {m.codigo}
                    </p>
                  )}
                </div>
                {process.clientId && (
                  <form action={toggleMovementVisibility} className="shrink-0">
                    <input type="hidden" name="movementId" value={m.id} />
                    <input
                      type="hidden"
                      name="visible"
                      value={m.visibleToClient ? "0" : "1"}
                    />
                    <button
                      type="submit"
                      title={
                        m.visibleToClient
                          ? "Ocultar esta movimentação para o cliente"
                          : "Tornar esta movimentação visível para o cliente"
                      }
                      className={`rounded-lg border px-2 py-1 text-[11px] font-medium ${
                        m.visibleToClient
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                          : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
                      }`}
                    >
                      {m.visibleToClient ? "Visível ao cliente" : "Oculta do cliente"}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </dt>
      <dd className="mt-0.5 text-sm text-slate-700 dark:text-zinc-200">
        {value ?? <span className="text-slate-300">—</span>}
      </dd>
    </div>
  );
}

function EditLinksForm({
  processId,
  clients,
  lawyers,
  currentClientId,
  currentAssigneeIds,
  onDone,
}: {
  processId: string;
  clients: Person[];
  lawyers: Person[];
  currentClientId: string | null;
  currentAssigneeIds: string[];
  onDone: () => void;
}) {
  const [pending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    formData.set("id", processId);
    startTransition(async () => {
      await updatePjeProcessLinks(formData);
      onDone();
    });
  }

  return (
    <form
      action={handleSubmit}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Cliente vinculado
          </label>
          <select
            name="clientId"
            defaultValue={currentClientId ?? ""}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-zinc-700 dark:bg-zinc-900"
          >
            <option value="">— Nenhum —</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Responsáveis
          </label>
          <select
            name="assignees"
            multiple
            defaultValue={currentAssigneeIds}
            size={Math.min(5, Math.max(3, lawyers.length))}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-zinc-700 dark:bg-zinc-900"
          >
            {lawyers.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={onDone}
          className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
        >
          {pending ? "Salvando…" : "Salvar"}
        </button>
      </div>
    </form>
  );
}

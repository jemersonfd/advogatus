"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { linkClientProcessMatches, searchClientProcessMatches } from "@/app/actions/client-process-matching";
import type { ClientProcessMatch, ClientProcessMatchSearch } from "@/lib/client-process-matching";
import { AppModal } from "@/components/ui/app-modal";

type Props = { clientId: string; clientName: string; cpfCnpj?: string | null };

function documentDigits(value?: string | null) {
  return (value ?? "").trim().replace(/^(CPF|CNPJ)\s*:?\s*/i, "").replace(/[\s./-]/g, "");
}

function formatDocument(value: string) {
  if (value.length === 11) return value.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (value.length === 14) return value.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return value || "Não informado";
}

export function ClientProcessMatcher({ clientId, clientName, cpfCnpj }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ClientProcessMatchSearch | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState<{ linked: number; primary: number; interested: number; alreadyLinked: number } | null>(null);

  const load = useCallback(async (requestedPage: number) => {
    setLoading(true);
    setError("");
    try {
      const response = await searchClientProcessMatches(clientId, requestedPage);
      setResult(response);
      setPage(response.page);
      setSelected(new Set());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível buscar processos.");
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    if (open && !result && !loading && !error) void load(1);
  }, [open, result, loading, error, load]);

  const available = useMemo(() => result?.matches.filter((match) => match.linkType === "NONE") ?? [], [result]);
  const pageAllSelected = available.length > 0 && available.every((match) => selected.has(match.id));
  const toggle = (id: string) => setSelected((previous) => {
    const next = new Set(previous);
    if (next.has(id)) next.delete(id);
    else if (next.size < 100) next.add(id);
    return next;
  });

  const close = () => {
    if (saving) return;
    setOpen(false);
    setConfirming(false);
    setSuccess(null);
  };

  async function confirmLink() {
    if (!result || selected.size === 0 || saving) return;
    setSaving(true);
    setError("");
    try {
      const linked = await linkClientProcessMatches({
        clientId,
        processIds: Array.from(selected),
        expectedDocument: result.client.normalizedDocument,
      });
      setSuccess(linked);
      setConfirming(false);
      setSelected(new Set());
      router.refresh();
      await load(page);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível vincular os processos.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => { setResult(null); setError(""); setSelected(new Set()); setOpen(true); setConfirming(false); setSuccess(null); }}
        aria-label={`Buscar processos para ${clientName}`}
        className="inline-flex items-center justify-center gap-2 rounded-lg border border-brand/20 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand transition hover:border-brand/40 hover:bg-brand-100 focus:outline-none focus:ring-2 focus:ring-brand/30 dark:border-brand/30 dark:bg-brand/10 dark:text-brand-200 dark:hover:bg-brand/20"
      >
        <SearchProcessIcon />
        <span>Buscar processos</span>
      </button>

      <AppModal open={open} onClose={close} title="Buscar processos do cliente" size="2xl">
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-zinc-700 dark:bg-zinc-800/60 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{clientName}</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">CPF/CNPJ: <span className="font-mono">{formatDocument(result?.client.normalizedDocument ?? documentDigits(cpfCnpj))}</span></p>
            </div>
            {result && <p className="shrink-0 text-sm font-medium text-slate-600 dark:text-zinc-300"><strong className="text-slate-900 dark:text-white">{result.total}</strong> {result.total === 1 ? "processo encontrado" : "processos encontrados"}</p>}
          </div>

          {loading ? (
            <div className="space-y-3" aria-label="Carregando processos">
              {[0, 1, 2].map((item) => <div key={item} className="h-[88px] animate-pulse rounded-xl bg-slate-100 dark:bg-zinc-800" />)}
            </div>
          ) : error ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
              <p>{error}</p>
              <button type="button" onClick={() => void load(page)} className="mt-3 font-semibold underline underline-offset-2">Tentar novamente</button>
            </div>
          ) : success ? (
            <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
              <p className="font-semibold text-emerald-900 dark:text-emerald-200">Vínculos concluídos</p>
              <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-300">{success.linked} vinculados · {success.primary} como cliente principal · {success.interested} como interessado · {success.alreadyLinked} já vinculados.</p>
              <button type="button" onClick={() => setSuccess(null)} className="mt-3 text-sm font-semibold text-emerald-900 underline underline-offset-2 dark:text-emerald-200">Voltar aos resultados</button>
            </div>
          ) : result?.total === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center dark:border-zinc-700">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-300"><SearchProcessIcon /></div>
              <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-zinc-100">Nenhum processo correspondente</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">A busca considera correspondências exatas de CPF/CNPJ nas partes do escritório.</p>
            </div>
          ) : result && !confirming ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={available.length === 0}
                  onClick={() => setSelected((previous) => {
                    const next = new Set(previous);
                    if (pageAllSelected) available.forEach((item) => next.delete(item.id));
                    else available.forEach((item) => { if (next.size < 100) next.add(item.id); });
                    return next;
                  })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  {pageAllSelected ? "Desmarcar página" : "Selecionar desta página"}
                </button>
                <p className="text-xs text-slate-500 dark:text-zinc-400">{selected.size}/100 selecionados</p>
              </div>
              <ul className="space-y-2">
                {result.matches.map((match) => (
                  <MatchRow key={match.id} match={match} checked={selected.has(match.id)} disabled={match.linkType !== "NONE" || (selected.size >= 100 && !selected.has(match.id))} onToggle={() => toggle(match.id)} />
                ))}
              </ul>
              <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-slate-100 pt-4 dark:border-zinc-800 sm:flex-row sm:items-center">
                <div className="flex items-center justify-between gap-2">
                  <button type="button" disabled={page <= 1} onClick={() => void load(page - 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300">Anterior</button>
                  <span className="text-xs text-slate-500 dark:text-zinc-400">Página {page} de {Math.max(1, Math.ceil(result.total / result.pageSize))}</span>
                  <button type="button" disabled={page >= Math.ceil(result.total / result.pageSize)} onClick={() => void load(page + 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300">Próxima</button>
                </div>
                <button type="button" disabled={selected.size === 0} onClick={() => setConfirming(true)} className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-40">Revisar vínculo ({selected.size})</button>
              </div>
            </>
          ) : result && confirming ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-950/30">
                <p className="font-semibold text-amber-950 dark:text-amber-200">Confirme o acesso aos processos</p>
                <p className="mt-1 text-sm leading-6 text-amber-900 dark:text-amber-300">Vincular estes {selected.size} processos concede ao cliente acesso a eles pelo portal. Processos com outro cliente principal serão preservados; este cliente será adicionado como interessado.</p>
              </div>
              <div className="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-zinc-700">
                {result.matches.filter((item) => selected.has(item.id)).map((item) => <p key={item.id} className="truncate text-xs text-slate-600 dark:text-zinc-300">{item.number || item.title}</p>)}
              </div>
              {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
              <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
                <button type="button" disabled={saving} onClick={() => { setConfirming(false); setError(""); }} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300">Voltar</button>
                <button type="button" disabled={saving} onClick={() => void confirmLink()} className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{saving ? "Vinculando…" : "Confirmar e conceder acesso"}</button>
              </div>
            </div>
          ) : null}
        </div>
      </AppModal>
    </>
  );
}

function MatchRow({ match, checked, disabled, onToggle }: { match: ClientProcessMatch; checked: boolean; disabled: boolean; onToggle: () => void }) {
  const already = match.linkType !== "NONE";
  return (
    <li className={`rounded-xl border p-3 transition ${checked ? "border-brand/40 bg-brand-50/60 dark:border-brand/40 dark:bg-brand/10" : "border-slate-200 bg-white dark:border-zinc-700 dark:bg-zinc-900"}`}>
      <label className={`flex items-start gap-3 ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}>
        <input type="checkbox" checked={checked} disabled={disabled} onChange={onToggle} className="mt-1 h-4 w-4 shrink-0 rounded accent-brand disabled:opacity-40" aria-label={`Selecionar ${match.number || match.title}`} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-slate-700 dark:text-zinc-200">{match.number || "Número não informado"}</span>
            {match.tribunal && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-zinc-800 dark:text-zinc-400">{match.tribunal}</span>}
            {already && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">{match.linkType === "PRIMARY" ? "Cliente principal" : "Já vinculado"}</span>}
          </div>
          <p className="mt-1 line-clamp-2 text-sm font-medium text-slate-800 dark:text-zinc-100">{match.title}</p>
          <div className="mt-2 space-y-1">
            {match.matchedParties.map((party, index) => <p key={`${party.name}-${index}`} className="truncate text-xs text-slate-500 dark:text-zinc-400"><span className="font-medium text-slate-700 dark:text-zinc-300">{party.name}</span> · {party.pole === "ACTIVE" ? "Polo ativo" : party.pole === "PASSIVE" ? "Polo passivo" : "Outro participante"}{party.proceduralRole ? ` · ${party.proceduralRole}` : ""}</p>)}
          </div>
          {match.wouldLinkAs === "INTERESTED" && !already && <p className="mt-2 text-[11px] font-medium text-amber-700 dark:text-amber-300">Cliente principal: {match.primaryClientName} · será preservado; vincular como interessado</p>}
        </div>
      </label>
    </li>
  );
}

function SearchProcessIcon() {
  return <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5M8 10.8h5.6M10.8 8v5.6" /></svg>;
}

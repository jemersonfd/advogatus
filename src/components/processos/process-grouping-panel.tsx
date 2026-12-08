"use client";

import { detachProcessGrouping, getProcessGrouping, saveProcessGrouping, searchProcessGroupCandidates } from "@/app/actions/process-groups";
import { AppModal } from "@/components/ui/app-modal";
import type { ProcessGroupKind, ProcessGroupMember, ProcessGroupingData } from "@/lib/process-group-types";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

type Props = { data: ProcessGroupingData; children: ReactNode };
type Candidate = ProcessGroupMember;
type Draft = { member: Candidate; selected: boolean; label: string; kind: ProcessGroupKind | "" };
const input = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15 dark:border-darkline dark:bg-darkpanel dark:text-slate-100";

export function ProcessGroupingPanel({ data: initial, children }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [data, setData] = useState(initial);
  const [overview, setOverview] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [detachOpen, setDetachOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [searchVersion, setSearchVersion] = useState(0);
  const [manageReady, setManageReady] = useState(false);
  const [loadingGrouping, setLoadingGrouping] = useState(false);
  const [groupingLoadError, setGroupingLoadError] = useState(false);
  const manageOpenRef = useRef(manageOpen);
  manageOpenRef.current = manageOpen;
  const activeMembers = data.group?.members ?? [data.anchor];

  useEffect(() => {
    if (!manageOpenRef.current) setData(initial);
  }, [initial]);
  useEffect(() => {
    if (!manageOpen || !manageReady) return;
    let live = true;
    setLoading(true);
    const timer = window.setTimeout(() => {
      searchProcessGroupCandidates(data.anchor.id, query).then((records) => {
        if (!live) return;
        setDrafts((current) => {
          const prior = new Map(current.map((d) => [d.member.id, d]));
          const base = data.group?.members ?? [data.anchor];
          // Keep selected results from previous queries before appending the new search,
          // preserving their labels, kinds, and selection state.
          const retained = current.filter((draft) => draft.selected).map((draft) => draft.member);
          const merged = [...base, ...retained, ...records].filter((m, i, all) => all.findIndex((x) => x.id === m.id) === i);
          return merged.map((member) => prior.get(member.id) ?? {
            member,
            selected: base.some((m) => m.id === member.id),
            label: member.grade || "Grau não informado",
            kind: "",
          });
        });
        setLoading(false);
      }).catch((e: unknown) => {
        if (live) { setError(messageOf(e)); setLoading(false); }
      });
    }, 250);
    return () => { live = false; window.clearTimeout(timer); };
  }, [manageOpen, manageReady, data.anchor.id, query, data.group, data.anchor, searchVersion]);

  const selected = useMemo(() => drafts.filter((d) => d.selected), [drafts]);
  const canSave = selected.length >= 2 && selected.length <= 50 && selected.every((d) => d.kind && d.label.trim() && d.label.trim().length <= 100);
  const detailUrl = (id: string) => `/dashboard/processos/${id}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`;
  function initialDrafts(grouping: ProcessGroupingData): Draft[] {
    const members = grouping.group?.members ?? [grouping.anchor];
    return members.map((member) => ({
      member,
      selected: true,
      label: member.label || member.grade || "Grau não informado",
      kind: member.kind ?? "",
    }));
  }

  function changeDraft(id: string, patch: Partial<Draft>) {
    setDrafts((current) => current.map((d) => d.member.id === id ? { ...d, ...patch } : d));
  }
  async function refresh() {
    const fresh = await getProcessGrouping(data.anchor.id);
    setData(fresh);
    router.refresh();
  }
  async function save() {
    setSaving(true); setError("");
    try {
      await saveProcessGrouping({
        anchorProcessId: data.anchor.id,
        expectedGroupId: data.group?.id ?? null,
        expectedRevision: data.group?.revision ?? null,
        title: title.trim() || data.group?.title || data.anchor.title,
        members: selected.map(({ member, label, kind }) => ({ processId: member.id, label: label.trim(), kind: kind as ProcessGroupKind })),
      });
      await refresh();
      setConfirmOpen(false); setManageOpen(false);
    } catch (e) { setError(messageOf(e)); }
    finally { setSaving(false); }
  }
  async function detach() {
    if (!data.group) return;
    setSaving(true); setError("");
    try {
      await detachProcessGrouping({ processId: data.anchor.id, expectedGroupId: data.group.id, expectedRevision: data.group.revision });
      await refresh();
      setDetachOpen(false);
    } catch (e) { setError(messageOf(e)); }
    finally { setSaving(false); }
  }
  function openManage() {
    if (saving) return;
    setError("");
    setManageOpen(true);
    setManageReady(false);
    setGroupingLoadError(false);
    setLoading(true);
    setQuery("");
    setDrafts([]);
    setTitle("");
    setSearchVersion((v) => v + 1);
    void reloadGroupingForEditor();
  }
  async function reloadGroupingForEditor() {
    setLoadingGrouping(true);
    setGroupingLoadError(false);
    setError("");
    try {
      const fresh = await getProcessGrouping(data.anchor.id);
      setData(fresh);
      setTitle(fresh.group?.title ?? fresh.anchor.title);
      setDrafts(initialDrafts(fresh));
      setManageReady(true);
      setError("");
    } catch (e) {
      setError(messageOf(e));
      setGroupingLoadError(true);
    } finally {
      setLoadingGrouping(false);
      setLoading(false);
    }
  }
  function closeManage() {
    if (saving || confirmOpen) return;
    setManageOpen(false);
    setManageReady(false);
    setDrafts([]);
    setQuery("");
    setError("");
  }

  const duplicateLabels = useMemo(() => {
    const counts = new Map<string, number>();
    for (const member of activeMembers) {
      const key = (member.label || "Sem rótulo").trim().toLocaleLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [activeMembers]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <nav aria-label="Abas do agrupamento" className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        {data.group ? <>
          <button type="button" aria-current={overview ? "page" : undefined} onClick={() => setOverview(true)} className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${overview ? "bg-brand text-white" : "border border-slate-200 bg-white text-slate-600 hover:border-brand dark:border-darkline dark:bg-darkbg dark:text-slate-300"}`}>Visão geral</button>
          {data.group.members.map((member, index) => {
            const isCurrent = member.id === data.anchor.id;
            const label = member.label || "Sem rótulo";
            const tabName = `${label}${(duplicateLabels.get(label.trim().toLocaleLowerCase()) ?? 0) > 1 ? ` · ${index + 1}` : ""}`;
            return <a key={member.id} href={detailUrl(member.id)} aria-current={isCurrent ? "page" : undefined} className={`max-w-[16rem] truncate rounded-lg border px-3 py-2 text-sm font-semibold transition ${isCurrent && !overview ? "border-brand bg-brand text-white" : isCurrent ? "border-brand/40 bg-brand-50 text-brand dark:bg-brand/10" : "border-slate-200 bg-white text-slate-600 hover:border-brand hover:text-brand dark:border-darkline dark:bg-darkbg dark:text-slate-300"}`}>
              {tabName}{isCurrent && overview && <span className="ml-1 text-[10px] uppercase opacity-75">Atual</span>}
              {member.kind === "OVERLAP" && <span className={`ml-1 text-[10px] font-bold uppercase ${isCurrent && !overview ? "text-white" : "text-amber-700 dark:text-amber-300"}`}>· Sobreposto</span>}
            </a>;
          })}
        </> : <button type="button" onClick={() => setOverview(false)} className="rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white">Processo atual</button>}
        </nav>
        <div className="ml-auto flex flex-wrap items-center gap-2">
        <button type="button" onClick={openManage} className="rounded-lg border border-brand/30 bg-brand-50 px-3 py-2 text-sm font-semibold text-brand transition hover:bg-brand-100 dark:bg-brand/10 dark:hover:bg-brand/20">{data.group ? "Gerenciar agrupamento" : "Agrupar processos"}</button>
        {data.group && <button type="button" onClick={() => setDetachOpen(true)} className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/30">Desvincular atual</button>}
        </div>
      </div>
      {!overview ? children : (
        <section className="space-y-4">
          <header className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-darkline dark:bg-darkbg">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand">Visão geral do agrupamento</p>
            <h2 className="mt-1 text-xl font-semibold text-slate-900 dark:text-white">{data.group?.title}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Registros relacionados, com tramitações, documentos e permissões mantidos separadamente.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Stat label="Registros" value={data.group?.members.length ?? 0} />
              <Stat label="Movimentações" value={activeMembers.reduce((n, m) => n + m.movements, 0)} />
              <Stat label="Audiências" value={activeMembers.reduce((n, m) => n + m.hearings, 0)} />
              <Stat label="Documentos" value={activeMembers.reduce((n, m) => n + m.documents, 0)} />
            </div>
          </header>
          <div className="grid gap-3 md:grid-cols-2">
            {activeMembers.map((member) => (
              <article key={member.id} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-darkline dark:bg-darkbg">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700 dark:bg-darkpanel dark:text-slate-200">{member.label || "Sem rótulo"}</span>
                      {member.kind === "OVERLAP" && <span className="rounded-md bg-amber-100 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">Registro sobreposto</span>}
                    </div>
                    <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{member.title}</p>
                    <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">{member.number || "Número não informado"}</p>
                  </div>
                  <a href={detailUrl(member.id)} className="shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-brand hover:bg-brand-50 dark:border-darkline dark:hover:bg-brand/10">Abrir registro</a>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center dark:border-darkline">
                  <Stat label="Movimentações" value={member.movements} />
                  <Stat label="Audiências" value={member.hearings} />
                  <Stat label="Documentos" value={member.documents} />
                </div>
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Cliente: {member.clientName || "Não informado"} · Responsáveis: {member.responsibleNames.join(", ") || "Não informados"}</p>
              </article>
            ))}
          </div>
          <button type="button" onClick={() => setDetachOpen(true)} className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/30">Desvincular este processo</button>
        </section>
      )}

      <AppModal open={manageOpen} onClose={closeManage} title={data.group ? "Gerenciar agrupamento" : "Agrupar processos"} size="2xl">
        <div className="space-y-4">
          <div className="rounded-xl border border-brand/15 bg-brand-50/70 p-3 text-sm text-slate-700 dark:bg-brand/10 dark:text-slate-300">
            Agrupar é apenas uma forma de visualizar vínculos: registros, documentos, movimentações, responsáveis e permissões continuam separados. O agrupamento não concede acesso ao portal.
          </div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">Título do agrupamento<input disabled={loadingGrouping} className={`${input} mt-1 disabled:opacity-60`} value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">Buscar por número ou título<input disabled={loadingGrouping} className={`${input} mt-1 disabled:opacity-60`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Digite um número de processo ou título…" /></label>
          {error && <ErrorNotice text={error} onRetry={() => { if (groupingLoadError) void reloadGroupingForEditor(); else { setError(""); setSearchVersion((v) => v + 1); } }} />}
          <div className="max-h-[42vh] space-y-2 overflow-y-auto pr-1">
            {loadingGrouping ? <div className="space-y-2" aria-label="Carregando agrupamento"><div className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-darkpanel" /><div className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-darkpanel" /></div> : drafts.map((draft) => {
              const unavailable = !!draft.member.groupId && draft.member.groupId !== data.group?.id;
              return <div key={draft.member.id} className={`rounded-xl border p-3 ${unavailable ? "border-slate-100 opacity-60 dark:border-darkline" : "border-slate-200 dark:border-darkline"}`}>
                <div className="flex items-start gap-3">
                  <input type="checkbox" className="mt-1 accent-[var(--brand)]" checked={draft.selected} disabled={unavailable || draft.member.id === data.anchor.id || (!draft.selected && selected.length >= 50)} onChange={(e) => changeDraft(draft.member.id, { selected: e.target.checked })} aria-label={`Selecionar ${draft.member.title}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold text-slate-900 dark:text-white">{draft.member.title}</span>{draft.member.id === data.anchor.id && <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand">PROCESSO ATUAL</span>}{unavailable && <span className="text-xs text-slate-500">Já pertence a outro agrupamento</span>}</div>
                    <p className="mt-1 font-mono text-xs text-slate-500">{draft.member.number || "Número não informado"} · Grau: {draft.member.grade || "não informado"}</p>
                    {draft.selected && !unavailable && <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <label className="text-[11px] font-semibold text-slate-500">Rótulo (obrigatório, até 100 caracteres)<input value={draft.label} maxLength={100} onChange={(e) => changeDraft(draft.member.id, { label: e.target.value })} className={`${input} mt-1`} /></label>
                      <label className="text-[11px] font-semibold text-slate-500">Tipo de relação (obrigatório)<select value={draft.kind} onChange={(e) => changeDraft(draft.member.id, { kind: e.target.value as ProcessGroupKind | "" })} className={`${input} mt-1`}><option value="">Selecione…</option><option value="TRAMITATION">Tramitação</option><option value="OVERLAP">Registro sobreposto</option></select></label>
                    </div>}
                  </div>
                </div>
              </div>;
            })}
            {loading && <div className="space-y-2" aria-label="Carregando sugestões"><div className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-darkpanel" /><div className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-darkpanel" /></div>}
            {!loadingGrouping && !loading && drafts.length === 0 && <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-darkline">Nenhum processo encontrado. Experimente outro número ou título.</div>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-darkline">
            <p className="text-xs text-slate-500">{selected.length} de 50 registros selecionados · mínimo de 2</p>
            <button type="button" disabled={!canSave || loadingGrouping} onClick={() => setConfirmOpen(true)} className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">Revisar agrupamento</button>
          </div>
        </div>
      </AppModal>
      <AppModal open={confirmOpen} onClose={() => !saving && setConfirmOpen(false)} title="Confirmar agrupamento" size="xl">
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">Confira os registros e os tipos de relação. Salvar substituirá a composição atual do agrupamento.</p>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{title || data.anchor.title}</h3>
          <div className="space-y-2">{selected.map((d) => <div key={d.member.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-darkline"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{d.member.title}</p><p className="font-mono text-xs text-slate-500">{d.member.number || "Número não informado"} · {d.label}</p></div><span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${d.kind === "OVERLAP" ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" : "bg-brand-50 text-brand dark:bg-brand/10"}`}>{d.kind === "OVERLAP" ? "Registro sobreposto" : "Tramitação"}</span></div>)}</div>
          {error && <ErrorNotice text={error} onRetry={() => void save()} />}
          <div className="flex justify-end gap-2"><button type="button" disabled={saving} onClick={() => setConfirmOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 dark:border-darkline dark:text-slate-300">Voltar</button><button type="button" disabled={saving} onClick={() => void save()} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Salvando…" : "Confirmar e salvar"}</button></div>
        </div>
      </AppModal>
      <AppModal open={detachOpen} onClose={() => !saving && setDetachOpen(false)} title="Desvincular processo">
        <div className="space-y-4"><p className="text-sm text-slate-600 dark:text-slate-300">O registro <strong>{data.anchor.number || data.anchor.title}</strong> será removido do agrupamento. Se restarem menos de dois registros, o agrupamento será dissolvido. Nenhum processo, documento ou movimentação será apagado.</p>{error && <ErrorNotice text={error} onRetry={() => void detach()} />}<div className="flex justify-end gap-2"><button type="button" disabled={saving} onClick={() => setDetachOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm disabled:opacity-50 dark:border-darkline">Cancelar</button><button type="button" disabled={saving} onClick={() => void detach()} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Desvinculando…" : "Desvincular"}</button></div></div>
      </AppModal>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) { return <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-darkpanel"><p className="text-lg font-semibold text-slate-900 dark:text-white">{value}</p><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p></div>; }
function ErrorNotice({ text, onRetry }: { text: string; onRetry: () => void }) { return <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200"><span>{text}</span><button type="button" onClick={onRetry} className="shrink-0 font-semibold underline">Tentar novamente</button></div>; }
function messageOf(error: unknown) { return error instanceof Error ? error.message : "Não foi possível concluir a operação. Tente novamente."; }

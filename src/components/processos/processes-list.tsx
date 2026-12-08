"use client";

import { createProcess, deleteProcess, updateProcess } from "@/app/actions/processes";
import { ProcessImportForm } from "@/components/processos/process-import-form";
import { ProcessClientMerge } from "@/components/processos/process-client-merge";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatProcessMoneyBRL } from "@/lib/process-money";
import { ProcessJudicialFields, type ProcessJudicialData } from "@/components/processos/process-judicial-fields";
import { ProcessHearingsEditor } from "@/components/processos/process-hearings-editor";
import type { ProcessHearingView } from "@/lib/process-hearings";
import { groupProcessList } from "@/lib/process-group-types";

/* ── Types ── */

export type ProcessItem = {
  id: string;
  title: string;
  number: string | null;
  description: string | null;
  status: string;
  companyId: string;
  companyName: string | null;
  clientId: string | null;
  clientName: string | null;
  dataProviderOverride: "DATAJUD" | "JUDIT" | null;
  juditTrackingActive: boolean;
  interestedClients: { id: string; name: string }[];
  assignees: { id: string; name: string }[];
  createdAt: string;
  stepCount: number;
  lastStepAt: string | null;
  parties: PartyItem[];
  hearings: ProcessHearingView[];
  legalArea: string | null;
  caseValue: string | null;
  caseValueVisible: boolean;
  phase: string | null;
  risk: string | null;
  judgmentValue: string | null;
  tribunal: string | null;
  vara: string | null;
  distributedAt: string | null;
  lastDistributionAt: string | null;
  judicialData: ProcessJudicialData;
  groupId?: string | null;
  groupTitle?: string | null;
  groupLabel?: string | null;
  groupKind?: "TRAMITATION" | "OVERLAP" | null;
  courtInstance?: string | null;
};

const EMPTY_PROCESS_HEARINGS: ProcessHearingView[] = [];

export type PersonOption = {
  id: string;
  name: string;
  companyId: string;
  processDataProvider?: "DATAJUD" | "JUDIT";
  juditTrackingDefault?: boolean;
};
export type CompanyOption = { id: string; name: string; defaultDataProvider: "DATAJUD" | "JUDIT" };
export type PartyPole = string;
export type PartyItem = {
  id?: string;
  pole: PartyPole;
  name: string;
  proceduralRole?: string | null;
  originalIdentification?: string | null;
  document: string | null;
  address?: string | null;
  email?: string | null;
  externalRepresentations?: { id: string; name: string }[];
  internalRepresentations?: { id: string; name: string }[];
};

/* ── Constants ── */

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Em andamento",
  CLOSED: "Encerrado",
  ARCHIVED: "Arquivado",
};

const STATUS_COLORS: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  CLOSED: "bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300",
  ARCHIVED: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
};

const PHASE_LABELS: Record<string, string> = {
  CONHECIMENTO: "Conhecimento",
  INSTRUCAO: "Instrução",
  CUMPRIMENTO: "Cumprimento",
  EXECUCAO: "Execução",
};

const RISK_LABELS: Record<string, string> = {
  MUITO_BAIXO: "Muito Baixo",
  BAIXO: "Baixo",
  MEDIO: "Médio",
  ALTO: "Alto",
  MUITO_ALTO: "Muito Alto",
};

const RISK_COLORS: Record<string, string> = {
  MUITO_BAIXO: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  BAIXO: "bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
  MEDIO: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  ALTO: "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  MUITO_ALTO: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
};

const LEGAL_AREAS = [
  { value: "CIVIL", label: "Cível" },
  { value: "CRIMINAL", label: "Criminal / Penal" },
  { value: "TRABALHISTA", label: "Trabalhista" },
  { value: "TRIBUTARIO", label: "Tributário / Fiscal" },
  { value: "FAMILIA", label: "Família e Sucessões" },
  { value: "EMPRESARIAL", label: "Empresarial / Societário" },
  { value: "ADMINISTRATIVO", label: "Administrativo" },
  { value: "AMBIENTAL", label: "Ambiental" },
  { value: "IMOBILIARIO", label: "Imobiliário" },
  { value: "PREVIDENCIARIO", label: "Previdenciário" },
  { value: "CONSUMIDOR", label: "Consumidor" },
  { value: "DIGITAL", label: "Digital / Tecnologia" },
];

const JUDGMENT_PHASES = ["CUMPRIMENTO", "EXECUCAO"];

function fmtBRL(v: string) {
  return formatProcessMoneyBRL(v);
}

/* ── Main component ── */

export function ProcessesList({
  processes,
  clients,
  lawyers,
  companies,
  canEdit,
  canSelectCompany,
  defaultCompanyId,
  currentUserId,
  unassignedCount,
  canManageResponsibilityReport,
}: {
  processes: ProcessItem[];
  clients: PersonOption[];
  lawyers: PersonOption[];
  companies: CompanyOption[];
  canEdit: boolean;
  canSelectCompany: boolean;
  defaultCompanyId: string | null;
  currentUserId: string;
  unassignedCount: number;
  canManageResponsibilityReport: boolean;
}) {
  const router = useRouter();
  const [openCreate, setOpenCreate] = useState(false);
  const [openImport, setOpenImport] = useState(false);
  const [openClientMerge, setOpenClientMerge] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [editing, setEditing] = useState<ProcessItem | null>(null);
  const [deleting, setDeleting] = useState<ProcessItem | null>(null);
  const [searchNumber, setSearchNumber] = useState("");
  const [searchClient, setSearchClient] = useState("");

  const filtered = useMemo(() => {
    const num = searchNumber.trim().toLowerCase();
    const cli = searchClient.trim().toLowerCase();
    const matches = (p: ProcessItem) => {
      const members = p.groupId ? processes.filter((member) => member.groupId === p.groupId) : [p];
      const matchNum = !num || members.some((member) => [
        member.number, member.title, member.description, member.status, member.companyName, member.clientName,
        member.tribunal, member.vara, member.courtInstance, member.legalArea, member.phase, member.risk,
        member.groupTitle, member.groupLabel, ...member.assignees.map((a) => a.name),
        ...member.interestedClients.map((c) => c.name), ...member.parties.map((party) => party.name),
      ].some((value) => value?.toLowerCase().includes(num)));
      const matchCli = !cli || members.some((member) =>
        [member.clientName, ...member.interestedClients.map((c) => c.name)].some((value) => value?.toLowerCase().includes(cli))
      );
      return matchNum && matchCli;
    };
    const matched = processes.filter(matches);
    const matchedGroups = new Set(matched.map((p) => p.groupId).filter((id): id is string => !!id));
    const included = processes.filter((p) => p.groupId ? matchedGroups.has(p.groupId) : matches(p));
    return groupProcessList(included);
  }, [processes, searchNumber, searchClient]);
  const underlyingVisibleCount = filtered.reduce((sum, p) => sum + (p.groupedRecords.length || 1), 0);
  const hasFilters = !!(searchNumber || searchClient);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 dark:border-darkline bg-white dark:bg-darkbg shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-darkline px-6 py-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Processos</h2>
          <p className="mt-0.5 text-sm text-slate-400 dark:text-slate-500">
            {filtered.length} {filtered.length === 1 ? "item" : "itens"} visíveis
            <span> · {underlyingVisibleCount} {underlyingVisibleCount === 1 ? "registro" : "registros"}{hasFilters ? ` de ${processes.length}` : ""}</span>
          </p>
        </div>
        {canEdit && (
          <div className="flex items-center gap-2">
            {canManageResponsibilityReport && unassignedCount > 0 && (
              <Link
                href="/dashboard/processos/responsaveis-pendentes"
                className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm font-semibold text-amber-900 transition hover:bg-amber-100"
              >
                Corrigir responsáveis ({unassignedCount})
              </Link>
            )}
              <button
                type="button"
                onClick={() => setOpenClientMerge(true)}
                title="Atualizar clientes e fases"
                aria-label="Atualizar clientes e fases"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-darkline bg-white dark:bg-darkpanel text-slate-600 dark:text-slate-300 shadow-sm transition hover:border-brand hover:bg-brand-50 hover:text-brand dark:hover:bg-brand/10"
              >
                <CrossArrowsIcon />
              </button>
            <button
              type="button"
              onClick={() => setOpenImport(true)}
              className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-darkline bg-white dark:bg-darkpanel px-3 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 shadow-sm transition hover:border-brand hover:text-brand"
            >
              <UploadIcon />
              <span>Importar Lote</span>
            </button>
            <button
              type="button"
              onClick={() => setOpenCreate(true)}
              className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
            >
              <PlusIcon />
              <span className="hidden sm:inline">Novo processo</span>
              <span className="sm:hidden">Novo</span>
            </button>
          </div>
        )}
      </div>

      {/* Search bar */}
      <div className="border-b border-slate-100 dark:border-darkline px-5 py-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchNumber}
              onChange={(e) => setSearchNumber(e.target.value)}
              placeholder="Número, título ou tramitação…"
              className="w-full rounded-lg border border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel py-2 pl-9 pr-4 text-sm text-slate-700 dark:text-slate-300 placeholder-slate-400 outline-none transition focus:border-brand focus:bg-white dark:focus:bg-darkbg focus:ring-2 focus:ring-brand/20"
            />
          </div>
          <div className="relative flex-1">
            <UserSearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchClient}
              onChange={(e) => setSearchClient(e.target.value)}
              placeholder="Nome do cliente…"
              className="w-full rounded-lg border border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel py-2 pl-9 pr-4 text-sm text-slate-700 dark:text-slate-300 placeholder-slate-400 outline-none transition focus:border-brand focus:bg-white dark:focus:bg-darkbg focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </div>
      </div>

      {/* Card grid (telas que não comportam a tabela) */}
      <div className="lg:hidden">
        {filtered.length === 0 ? (
          <EmptyState canEdit={canEdit} empty={processes.length === 0} />
        ) : (
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 md:grid-cols-2">
            {filtered.map((p) => (
              <div
                key={p.id}
                role="button"
                tabIndex={0}
                onClick={() => router.push(`/dashboard/processos/${p.id}`)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); router.push(`/dashboard/processos/${p.id}`); } }}
                className="flex cursor-pointer flex-col gap-3 rounded-xl border border-slate-200 dark:border-darkline bg-white dark:bg-darkbg p-4 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand">
                      <FolderIcon />
                    </div>
                    <span className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                      {p.groupId ? p.groupTitle || p.title : p.title}
                    </span>
                  </div>
                  {!p.groupId && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_COLORS[p.status] ?? "bg-slate-100 text-slate-600"}`}>
                    {STATUS_LABELS[p.status] ?? p.status}
                  </span>}
                </div>

                <div className="flex flex-col gap-1">
                  {!p.groupId && p.number && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <HashIcon />
                      <span className="font-mono">{p.number}</span>
                    </div>
                  )}
                  {!p.groupId && p.clientName && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <PersonIcon />
                      <span className="truncate">{p.clientName}</span>
                    </div>
                  )}
                  {p.groupId && p.groupedRecords.length > 0 && (
                    <div className="mt-1 space-y-1 rounded-lg bg-slate-50 p-2.5 dark:bg-darkpanel">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{p.groupedRecords.length} registros relacionados · tramitações independentes</p>
                      {p.groupedRecords.map((member) => <div key={member.id} className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="rounded bg-white px-1.5 py-0.5 font-semibold dark:bg-darkbg">{member.groupLabel || "Sem rótulo"}</span>
                        {member.groupKind === "OVERLAP" && <span className="rounded bg-amber-100 px-1.5 py-0.5 font-bold uppercase text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">Sobreposto</span>}
                        <span className="font-mono">{member.number || "Número não informado"}</span>
                      </div>)}
                    </div>
                  )}
                  {!p.groupId && p.assignees.length > 0 && (
                    <div className="flex items-start gap-1.5 text-xs text-slate-400 dark:text-slate-500">
                      <BriefcaseIcon className="mt-0.5 shrink-0" />
                      <span className="truncate">{p.assignees.map((a) => a.name).join(", ")}</span>
                    </div>
                  )}
                  {!p.groupId && p.legalArea && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
                      <ScaleIcon />
                      <span>{LEGAL_AREAS.find((a) => a.value === p.legalArea)?.label ?? p.legalArea}</span>
                    </div>
                  )}
                  {!p.groupId && p.phase && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
                      <LayersIcon />
                      <span>{PHASE_LABELS[p.phase] ?? p.phase}</span>
                    </div>
                  )}
                  {!p.groupId && p.risk && (
                    <span className={`self-start rounded-full px-2 py-0.5 text-[10px] font-semibold ${RISK_COLORS[p.risk] ?? "bg-slate-100 text-slate-600"}`}>
                      Risco: {RISK_LABELS[p.risk] ?? p.risk}
                    </span>
                  )}
                </div>

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 dark:border-darkline pt-2.5">
                  <div className="flex min-w-0 flex-col gap-0.5 text-xs text-slate-400 dark:text-slate-500">
                    <span className="flex items-center gap-1">
                      <StepsIcon />
                      {p.groupId ? `${p.stepCount} movimentações no total` : `${p.stepCount} ${p.stepCount === 1 ? "movimentação" : "movimentações"}`}
                    </span>
                    <span className="flex items-center gap-1">
                      <ClockIcon />
                      {p.lastStepAt
                        ? `${p.groupId ? "Atividade mais recente entre registros" : "Última"}: ${new Date(p.lastStepAt).toLocaleDateString("pt-BR", { timeZone: "America/Recife" })}`
                        : "Sem movimentações"}
                    </span>
                  </div>
                  {canEdit && !p.groupId && (
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <button type="button" onClick={() => setEditing(p)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-brand-50 hover:text-brand" title="Editar">
                        <EditIcon />
                      </button>
                      <button type="button" onClick={() => setDeleting(p)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500" title="Excluir">
                        <TrashIcon />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto lg:block">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 dark:border-darkline">
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Número</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Título</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Cliente</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Área / Fase</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Risco</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Status</th>
              <th className="px-6 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7}>
                  <EmptyState canEdit={canEdit} empty={processes.length === 0} />
                </td>
              </tr>
            )}
            {filtered.map((p) => (
              <tr
                key={p.id}
                onClick={() => router.push(`/dashboard/processos/${p.id}`)}
                className="group cursor-pointer border-b border-slate-50 dark:border-darkline transition-colors last:border-0 hover:bg-slate-50/70 dark:hover:bg-darkpanel/50"
              >
                <td className="px-6 py-3.5 text-slate-500 dark:text-slate-400">
                    {p.groupId ? <span className="text-xs font-semibold text-brand">{p.groupedRecords.length} registros</span> : p.number ? <span className="font-mono text-xs">{p.number}</span> : <span className="text-slate-300 dark:text-slate-600">—</span>}
                </td>
                <td className="px-6 py-3.5">
                  <span className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-brand">
                    {p.groupId ? p.groupTitle || p.title : p.title}
                    {p.groupId && <div className="mt-1 flex max-w-md flex-wrap gap-1">
                      {p.groupedRecords.map((member) => <span key={member.id} className={`rounded px-1.5 py-0.5 text-[10px] ${member.groupKind === "OVERLAP" ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" : "bg-slate-100 text-slate-600 dark:bg-darkpanel dark:text-slate-300"}`}>{member.groupLabel || "Sem rótulo"} · {member.number || "sem número"}{member.groupKind === "OVERLAP" ? " · SOBREPOSTO" : ""}</span>)}
                    </div>}
                    {p.groupId && <p className="mt-1 text-[10px] font-medium text-slate-400">{p.stepCount} movimentações no total · tramitações independentes</p>}
                  </span>
                </td>
                <td className="px-6 py-3.5 text-slate-500 dark:text-slate-400">
                  {p.groupId ? <span className="text-xs text-slate-400">Registros independentes</span> : p.clientName ?? <span className="text-slate-300 dark:text-slate-600">—</span>}
                </td>
                <td className="px-6 py-3.5">
                  <div className="flex flex-col gap-0.5">
                    {!p.groupId && p.legalArea && <span className="text-xs text-slate-500 dark:text-slate-400">{LEGAL_AREAS.find((a) => a.value === p.legalArea)?.label ?? p.legalArea}</span>}
                    {!p.groupId && p.phase && <span className="text-xs text-slate-400 dark:text-slate-500">{PHASE_LABELS[p.phase] ?? p.phase}</span>}
                    {p.groupId && <span className="text-xs text-slate-400">Visualização agregada indisponível</span>}
                    {!p.groupId && !p.legalArea && !p.phase && <span className="text-slate-300 dark:text-slate-600">—</span>}
                  </div>
                </td>
                <td className="px-6 py-3.5">
                  {!p.groupId && p.risk ? (
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${RISK_COLORS[p.risk] ?? "bg-slate-100 text-slate-600"}`}>
                      {RISK_LABELS[p.risk] ?? p.risk}
                    </span>
                  ) : <span className="text-slate-300">—</span>}
                </td>
                <td className="px-6 py-3.5">
                  {!p.groupId && <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_COLORS[p.status] ?? "bg-slate-100 text-slate-600"}`}>
                    {STATUS_LABELS[p.status] ?? p.status}
                  </span>}
                  {p.groupId && <span className="text-xs text-slate-400">Por registro</span>}
                </td>
                <td className="px-6 py-3.5">
                  <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                    {canEdit && !p.groupId ? (
                      <>
                        <button type="button" onClick={() => setEditing(p)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-brand-50 hover:text-brand" title="Editar">
                          <EditIcon />
                        </button>
                        <button type="button" onClick={() => setDeleting(p)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500" title="Excluir">
                          <TrashIcon />
                        </button>
                      </>
                    ) : p.groupId ? <span className="text-xs text-slate-400">Abra o registro para editar</span> : (
                      <span className="text-slate-300">—</span>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modals */}
      <AppModal open={openImport} onClose={() => { if (!importBusy) setOpenImport(false); }} title="Importar processos em lote" size="2xl">
        <ProcessImportForm
          companies={companies}
          canSelectCompany={canSelectCompany}
          defaultCompanyId={defaultCompanyId}
          onBusyChange={setImportBusy}
          onDone={() => setOpenImport(false)}
        />
      </AppModal>

      <ProcessClientMerge
        open={openClientMerge}
        onClose={() => setOpenClientMerge(false)}
        companies={companies}
        canSelectCompany={canSelectCompany}
        defaultCompanyId={defaultCompanyId}
      />

      <AppModal open={openCreate} onClose={() => setOpenCreate(false)} title="Novo processo">
        <ProcessForm
          clients={clients}
          lawyers={lawyers}
          companies={companies}
          canSelectCompany={canSelectCompany}
          defaultCompanyId={defaultCompanyId}
          currentUserId={currentUserId}
          onSubmitted={() => setOpenCreate(false)}
        />
      </AppModal>

      <AppModal open={!!editing} onClose={() => setEditing(null)} title="Editar processo">
        {editing && (
          <ProcessForm
            process={editing}
            clients={clients}
            lawyers={lawyers}
            companies={companies}
            canSelectCompany={canSelectCompany}
            defaultCompanyId={defaultCompanyId}
            currentUserId={currentUserId}
            onSubmitted={() => setEditing(null)}
          />
        )}
      </AppModal>

      <ConfirmDeleteModal
        open={!!deleting}
        description={deleting ? `Deseja excluir o processo "${deleting.title}"? Todas as movimentações serão removidas. Esta ação não poderá ser desfeita.` : ""}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          const fd = new FormData();
          fd.set("id", deleting.id);
          void deleteProcess(fd);
          setDeleting(null);
        }}
      />
    </section>
  );
}

/* ── Compact combobox dropdown ── */

function ComboboxPicker({
  options,
  selectedId,
  onSelect,
  emptyLabel = "Nenhum",
  placeholder = "Selecionar…",
}: {
  options: { id: string; name: string }[];
  selectedId: string;
  onSelect: (opt: { id: string; name: string } | null) => void;
  emptyLabel?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  const selectedName = options.find((o) => o.id === selectedId)?.name ?? "";

  const visible = search.trim()
    ? options.filter((o) => o.name.toLowerCase().includes(search.trim().toLowerCase()))
    : options;

  function handleSelect(opt: { id: string; name: string } | null) {
    onSelect(opt);
    setOpen(false);
    setSearch("");
  }

  useEffect(() => {
    if (!open) return;
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [open]);

  return (
    <div ref={ref} className="relative mt-1">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full flex items-center justify-between rounded-xl border border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel px-3 py-2.5 text-sm text-left outline-none transition hover:bg-white dark:hover:bg-darkline focus:border-brand focus:ring-2 focus:ring-brand/10 ${selectedId ? "text-slate-900 dark:text-slate-100" : "text-slate-400"}`}
      >
        <span className="truncate">{selectedId ? selectedName : placeholder}</span>
        <svg className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-xl border border-slate-200 dark:border-darkline bg-white dark:bg-darkpanel shadow-lg">
          <div className="relative border-b border-slate-100 dark:border-darkline">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              autoFocus
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome…"
              className="w-full bg-transparent py-2 pl-9 pr-3 text-sm text-slate-700 dark:text-slate-300 placeholder-slate-400 outline-none"
            />
          </div>
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-50 dark:divide-darkline">
            <button
              type="button"
              onClick={() => handleSelect(null)}
              className={`w-full px-3 py-2 text-left text-sm transition hover:bg-slate-50 dark:hover:bg-darkline ${!selectedId ? "font-semibold text-brand" : "text-slate-400"}`}
            >
              {emptyLabel}
            </button>
            {visible.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-400 dark:text-slate-500">Nenhum resultado</p>
            ) : (
              visible.map((o) => (
                <button
                  type="button"
                  key={o.id}
                  onClick={() => handleSelect(o)}
                  className={`w-full px-3 py-2 text-left text-sm transition hover:bg-slate-50 dark:hover:bg-darkline ${selectedId === o.id ? "font-semibold text-brand" : "text-slate-800 dark:text-slate-200"}`}
                >
                  {o.name}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Editor compartilhado de partes e participantes ── */

type PartyRow = {
  id?: string;
  key: string;
  mode: "CLIENT" | "MANUAL";
  pole: string;
  name: string;
  proceduralRole: string;
  originalIdentification: string;
  document: string;
  address: string;
  email: string;
  selectedClientId: string;
};

function makeKey() {
  return `p_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
}

export function ProcessPartiesEditor({
  initial,
  clients,
  fieldName,
}: {
  initial: PartyItem[];
  clients: PersonOption[];
  fieldName: string;
}) {
  const [rows, setRows] = useState<PartyRow[]>(() =>
    initial.length === 0
      ? []
      : initial.map((p) => {
          const matched = clients.find((c) => c.name === p.name);
          return {
            id: p.id,
            key: makeKey(),
            mode: matched ? "CLIENT" : "MANUAL",
            pole: p.pole,
            name: p.name,
            proceduralRole: p.proceduralRole ?? "",
            originalIdentification: p.originalIdentification ?? "",
            document: p.document ?? "",
            address: p.address ?? "",
            email: p.email ?? "",
            selectedClientId: matched?.id ?? "",
          };
        })
  );
  function update(key: string, patch: Partial<PartyRow>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }
  function remove(key: string) {
    setRows((prev) => prev.filter((r) => r.key !== key));
  }
  function add() {
    setRows((prev) => [
      ...prev,
      {
        key: makeKey(),
        mode: "MANUAL",
        pole: "OTHER",
        name: "",
        proceduralRole: "",
        originalIdentification: "",
        document: "",
        address: "",
        email: "",
        selectedClientId: "",
      },
    ]);
  }

  const json = JSON.stringify(
    rows
      .map((r) => ({
        ...(r.id ? { id: r.id } : {}),
        pole: r.pole,
        name: r.name.trim(),
        proceduralRole: r.proceduralRole.trim(),
        originalIdentification: r.originalIdentification.trim(),
        document: r.document.trim(),
        address: r.address.trim(),
        email: r.email.trim(),
      }))
      .filter((r) => r.name.length > 0 || "id" in r)
  );

  return (
    <div className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel p-3 space-y-3">
      <div className="flex items-center gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Partes e participantes</p>
          <p className="mt-0.5 text-[11px] text-slate-400">Usar um cliente apenas preenche o nome; não concede acesso ao portal.</p>
        </div>
        <button
          type="button"
          onClick={add}
          className="ml-auto inline-flex items-center gap-1 rounded-lg border border-brand/20 bg-white dark:bg-darkbg px-2.5 py-1 text-[11px] font-semibold text-brand transition hover:bg-brand-50 dark:hover:bg-brand/10"
        >
          <PlusIcon /> Adicionar participante
        </button>
      </div>

      <input type="hidden" name={fieldName} value={json} />
      {rows.length === 0 ? (
        <p className="px-1 text-xs text-slate-400">Nenhuma parte ou participante adicionado.</p>
      ) : (
        <div className="space-y-2">
          {rows.map((row) => (
            <div key={row.key} className="rounded-lg border border-slate-200 dark:border-darkline bg-white dark:bg-darkbg p-3 space-y-3">
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <select
                  aria-label="Polo ou tipo de participante"
                  value={row.pole}
                  onChange={(event) => update(row.key, { pole: event.target.value })}
                  className={inputCls}
                >
                  <option value="ACTIVE">Polo ativo</option>
                  <option value="PASSIVE">Polo passivo</option>
                  <option value="THIRD_PARTY">Terceiro participante</option>
                  <option value="OTHER">Outro participante</option>
                  {!["ACTIVE", "PASSIVE", "THIRD_PARTY", "OTHER"].includes(row.pole) && (
                    <option value={row.pole}>{row.pole}</option>
                  )}
                </select>
                <div className="flex rounded-lg border border-slate-200 dark:border-darkline overflow-hidden text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => update(row.key, { mode: "CLIENT", selectedClientId: "" })}
                    className={`px-2.5 py-1 transition ${row.mode === "CLIENT" ? "bg-brand text-white" : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-darkpanel"}`}
                  >
                    Usar nome de cliente
                  </button>
                  <button
                    type="button"
                    onClick={() => update(row.key, { mode: "MANUAL" })}
                    className={`px-2.5 py-1 transition ${row.mode === "MANUAL" ? "bg-brand text-white" : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-darkpanel"}`}
                  >
                    Manual
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => remove(row.key)}
                  className="ml-auto rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-500"
                  title="Remover parte"
                >
                  <TrashIcon />
                </button>
              </div>

              {row.mode === "CLIENT" ? (
                clients.length === 0 ? (
                  <p className="px-1 text-xs text-slate-400">Nenhum cliente disponível</p>
                ) : (
                  <ComboboxPicker
                    options={clients}
                    selectedId={row.selectedClientId}
                    onSelect={(opt) =>
                      update(row.key, {
                        selectedClientId: opt?.id ?? "",
                        name: opt?.name ?? "",
                      })
                    }
                    emptyLabel="Nenhum"
                    placeholder="Selecionar cliente…"
                  />
                )
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder="Nome da parte ou participante"
                    value={row.name}
                    onChange={(e) => update(row.key, { name: e.target.value })}
                    className={inputCls}
                    maxLength={300}
                  />
                  <input
                    type="text"
                    placeholder="Documento (CPF, CNPJ ou outro)"
                    value={row.document}
                    onChange={(e) => update(row.key, { document: e.target.value })}
                    className={inputCls}
                    maxLength={80}
                  />
                </div>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Papel processual"
                  value={row.proceduralRole}
                  onChange={(e) => update(row.key, { proceduralRole: e.target.value })}
                  className={inputCls}
                  maxLength={255}
                />
                <input
                  type="text"
                  placeholder="Identificação original no processo"
                  value={row.originalIdentification}
                  onChange={(e) => update(row.key, { originalIdentification: e.target.value })}
                  className={inputCls}
                  maxLength={255}
                />
                <input
                  type="email"
                  placeholder="E-mail"
                  value={row.email}
                  onChange={(e) => update(row.key, { email: e.target.value })}
                  className={inputCls}
                  maxLength={320}
                />
                <textarea
                  placeholder="Endereço"
                  value={row.address}
                  onChange={(e) => update(row.key, { address: e.target.value })}
                  className={`${inputCls} resize-y`}
                  maxLength={2000}
                  rows={2}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Multi-select responsáveis com chips ── */

function AssigneePicker({
  lawyers,
  selectedIds,
  onChange,
  inputName = "assigneeIds",
  placeholder = "Selecionar responsáveis…",
}: {
  lawyers: PersonOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  inputName?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  const unselected = lawyers.filter((l) => !selectedIds.includes(l.id));
  const visible = search.trim()
    ? unselected.filter((l) => l.name.toLowerCase().includes(search.trim().toLowerCase()))
    : unselected;

  function add(id: string) {
    onChange([...selectedIds, id]);
    setSearch("");
  }

  function remove(id: string) {
    onChange(selectedIds.filter((x) => x !== id));
  }

  useEffect(() => {
    if (!open) return;
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [open]);

  if (lawyers.length === 0) {
    return <p className="mt-1 text-xs text-slate-400">Nenhum profissional disponível</p>;
  }

  return (
    <div ref={ref} className="relative mt-1">
      {/* Hidden inputs for form submission */}
      {selectedIds.map((id) => (
        <input key={id} type="hidden" name={inputName} value={id} />
      ))}

      {/* Chips trigger */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => e.key === "Enter" && setOpen((o) => !o)}
        className="min-h-[42px] flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel px-2.5 py-2 cursor-pointer transition hover:bg-white dark:hover:bg-darkline"
      >
        {selectedIds.length === 0 ? (
          <span className="px-1 text-sm text-slate-400">{placeholder}</span>
        ) : (
          selectedIds.map((id) => {
            const lawyer = lawyers.find((l) => l.id === id);
            if (!lawyer) return null;
            return (
              <span key={id} className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand">
                {lawyer.name}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); remove(id); }}
                  className="rounded-full text-brand/60 hover:text-brand"
                >
                  <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
                </button>
              </span>
            );
          })
        )}
        <svg className={`ml-auto h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </div>

      {/* Dropdown */}
      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-xl border border-slate-200 dark:border-darkline bg-white dark:bg-darkpanel shadow-lg">
          <div className="relative border-b border-slate-100 dark:border-darkline">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              autoFocus
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome…"
              className="w-full bg-transparent py-2 pl-9 pr-3 text-sm text-slate-700 dark:text-slate-300 placeholder-slate-400 outline-none"
            />
          </div>
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-50 dark:divide-darkline">
            {visible.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-400 dark:text-slate-500">
                {unselected.length === 0 ? "Todos os responsáveis foram selecionados" : "Nenhum resultado"}
              </p>
            ) : (
              visible.map((l) => (
                <button
                  type="button"
                  key={l.id}
                  onClick={() => add(l.id)}
                  className="w-full px-3 py-2 text-left text-sm text-slate-800 dark:text-slate-200 transition hover:bg-slate-50 dark:hover:bg-darkline"
                >
                  {l.name}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Section divider ── */

function SectionDivider({ title }: { title: string }) {
  return (
    <div className="sm:col-span-2 flex items-center gap-3 pt-2">
      <p className="shrink-0 text-[11px] font-bold uppercase tracking-widest text-slate-400">{title}</p>
      <div className="flex-1 border-t border-slate-100" />
    </div>
  );
}

/* ── Wizard step indicator ── */

const WIZARD_STEPS = [
  { label: "Identificação" },
  { label: "Partes" },
  { label: "Jurídico & Financeiro" },
  { label: "Dados judiciais" },
  { label: "Fonte de Dados" },
];

function WizardStepIndicator({ current }: { current: number }) {
  return (
    <div className="mb-6 grid grid-cols-5 items-start">
      {WIZARD_STEPS.map((s, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <div key={i} className="relative flex min-w-0 flex-col items-center">
            {i > 0 && (
              <div
                className={`absolute top-3.5 h-0.5 transition-colors ${i <= current ? "bg-brand" : "bg-slate-200"}`}
                style={{ left: "-50%", right: "50%" }}
              />
            )}
            <div className="relative z-10 flex flex-col items-center gap-1">
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-colors
                  ${done ? "bg-brand text-white" : active ? "border-2 border-brand bg-white dark:bg-darkbg text-brand" : "border-2 border-slate-200 dark:border-darkline bg-white dark:bg-darkbg text-slate-400"}`}
              >
                {done ? (
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>
                ) : (
                  i + 1
                )}
              </div>
              <span className={`hidden px-1 text-center text-[10px] font-semibold leading-tight sm:block ${active ? "text-brand" : done ? "text-slate-500" : "text-slate-300"}`}>
                {s.label}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ── Process form (wizard) ── */

function ProcessForm({
  process,
  clients,
  lawyers,
  companies,
  canSelectCompany,
  defaultCompanyId,
  currentUserId,
  onSubmitted,
}: {
  process?: ProcessItem;
  clients: PersonOption[];
  lawyers: PersonOption[];
  companies: CompanyOption[];
  canSelectCompany: boolean;
  defaultCompanyId: string | null;
  currentUserId: string;
  onSubmitted: () => void;
}) {
  const initialCompanyId = process?.companyId ?? defaultCompanyId ?? "";
  const currentUserIsLawyerInInitialCompany =
    lawyers.some((lawyer) => lawyer.id === currentUserId && lawyer.companyId === initialCompanyId);
  const defaultAssigneeId = !process && currentUserIsLawyerInInitialCompany ? currentUserId : "";
  const initialAssigneeIds = process
    ? process.assignees.map((assignee) => assignee.id)
    : defaultAssigneeId
      ? [defaultAssigneeId]
      : [];
  const [step, setStep] = useState(0);
  const [selectedCompanyId, setSelectedCompanyId] = useState(initialCompanyId);
  const [number, setNumber] = useState(process?.number ?? "");
  const [title, setTitle] = useState(process?.title ?? "");
  const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<string[]>(initialAssigneeIds);
  const [selectedClientId, setSelectedClientId] = useState(process?.clientId ?? "");
  const [providerOverride, setProviderOverride] = useState<"INHERIT" | "DATAJUD" | "JUDIT">(
    process?.juditTrackingActive ? "JUDIT" : process?.dataProviderOverride ?? "INHERIT"
  );
  const initialClient = clients.find((client) => client.id === process?.clientId);
  const [juditTrackingRequested, setJuditTrackingRequested] = useState(
    process?.juditTrackingActive ?? (!process && !!initialClient?.juditTrackingDefault)
  );
  const [selectedInterestedClientIds, setSelectedInterestedClientIds] = useState<string[]>(
    process?.interestedClients?.map((c) => c.id) ?? []
  );
  const [phase, setPhase] = useState(process?.phase ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [trackingConfirmationOpen, setTrackingConfirmationOpen] = useState(false);
  const [pendingFormData, setPendingFormData] = useState<FormData | null>(null);

  const saveProcess = async (fd: FormData) => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (process) {
        const result = await updateProcess(fd);
        if (result.warning) window.alert(result.warning);
      } else {
        const result = await createProcess(fd);
        if (result.warning) window.alert(result.warning);
      }
      onSubmitted();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao salvar o processo.";
      setErrorMsg(msg);
      setSubmitting(false);
    }
  };

  const action = async (fd: FormData) => {
    if (juditTrackingRequested && !process?.juditTrackingActive) {
      setPendingFormData(fd);
      setTrackingConfirmationOpen(true);
      return;
    }
    await saveProcess(fd);
  };

  /** Valida os campos obrigatórios do passo atual antes de avançar.
   *  Os campos required ficam ocultos via `display:none` quando o passo
   *  não está visível, e o navegador bloqueia silenciosamente o submit
   *  ao tentar focar um inválido. Para evitar isso, validamos por etapa
   *  e usamos `noValidate` no form. */
  function tryAdvance(formEl: HTMLFormElement | null) {
    if (step === 0 && selectedAssigneeIds.length === 0) {
      setErrorMsg("Selecione ao menos um advogado responsável.");
      return;
    }
    if (!formEl) {
      setStep((s) => s + 1);
      return;
    }
    const visible = formEl.querySelectorAll<HTMLElement>(
      `[data-wizard-step="${step}"] :is(input, select, textarea)`
    );
    for (const el of Array.from(visible)) {
      const input = el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
      if (typeof input.checkValidity === "function" && !input.checkValidity()) {
        if (typeof (input as HTMLInputElement).reportValidity === "function") {
          (input as HTMLInputElement).reportValidity();
        }
        return;
      }
    }
    setStep((s) => s + 1);
  }

  const filteredClients = canSelectCompany && selectedCompanyId
    ? clients.filter((c) => c.companyId === selectedCompanyId)
    : clients;
  const filteredLawyers = canSelectCompany && selectedCompanyId
    ? lawyers.filter((l) => l.companyId === selectedCompanyId)
    : lawyers;
  const inheritedProvider =
    filteredClients.find((client) => client.id === selectedClientId)?.processDataProvider ??
    companies.find((company) => company.id === selectedCompanyId)?.defaultDataProvider ??
    "DATAJUD";
  const effectiveProvider = providerOverride === "INHERIT" ? inheritedProvider : providerOverride;

  function handleCompanyChange(id: string) {
    setSelectedCompanyId(id);
    const currentUserIsLawyerInTargetCompany =
      lawyers.some((lawyer) => lawyer.id === currentUserId && lawyer.companyId === id);
    setSelectedAssigneeIds(currentUserIsLawyerInTargetCompany ? [currentUserId] : []);
    setSelectedClientId("");
    setSelectedInterestedClientIds([]);
    if (!process) setJuditTrackingRequested(false);
  }

  const showJudgment = JUDGMENT_PHASES.includes(phase);

  return (
    <form action={action} noValidate className="flex flex-col gap-0">
      {/* Always-present hidden fields */}
      {process && <input type="hidden" name="id" value={process.id} />}
      {!canSelectCompany && <input type="hidden" name="companyId" value={initialCompanyId} />}
      <input type="hidden" name="clientId" value={selectedClientId} />

      <WizardStepIndicator current={step} />

      {/* ── Step 0: Identificação ── */}
      <div data-wizard-step="0" className={`grid gap-4 sm:grid-cols-2 ${step === 0 ? "" : "hidden"}`}>
        <SectionDivider title="Identificação" />

        <div className="sm:col-span-2">
          <label className={labelCls}>Número do processo *</label>
          <input
            name="number"
            required
            minLength={1}
            value={number}
            onChange={(event) => setNumber(event.target.value)}
            className={inputCls}
            placeholder="0000000-00.0000.0.00.0000"
          />
          {!process && (
            <p className="mt-1 text-[11px] text-slate-500">
              Informe o número CNJ do processo.
            </p>
          )}
        </div>

        <div className="sm:col-span-2">
          <label className={labelCls}>Título *</label>
          <input
            name="title"
            required
            minLength={2}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
            }}
            className={inputCls}
            placeholder="Ex: Autor x Réu"
          />
        </div>

        <div>
          <label className={labelCls}>Status</label>
          <select name="status" defaultValue={process?.status ?? "ACTIVE"} className={inputCls}>
            <option value="ACTIVE">Em andamento</option>
            <option value="CLOSED">Encerrado</option>
            <option value="ARCHIVED">Arquivado</option>
          </select>
        </div>
        <SectionDivider title="Vínculo e responsáveis" />

        {canSelectCompany && (
          <div className="sm:col-span-2">
            <label className={labelCls}>Escritório *</label>
            <select name="companyId" required value={selectedCompanyId} onChange={(e) => handleCompanyChange(e.target.value)} className={inputCls}>
              <option value="">Selecione...</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        )}

        <div className="sm:col-span-2">
          <label className={labelCls}>Cliente vinculado (opcional)</label>
          <ComboboxPicker
            options={filteredClients}
            selectedId={selectedClientId}
            onSelect={(opt) => {
              const clientId = opt?.id ?? "";
              setSelectedClientId(clientId);
              if (!process) {
                setJuditTrackingRequested(
                  !!filteredClients.find((client) => client.id === clientId)?.juditTrackingDefault
                );
              }
            }}
            emptyLabel="Nenhum"
            placeholder="Selecionar cliente…"
          />
          {canSelectCompany && !selectedCompanyId && (
            <p className="mt-1 text-[11px] text-slate-400">Selecione um escritório para filtrar</p>
          )}
        </div>

        <div className="sm:col-span-2">
          <label className={labelCls}>
            Outros Interessados (opcional){" "}
            {selectedInterestedClientIds.length > 0 && (
              <span className="ml-1 rounded-full bg-slate-400 px-1.5 py-0.5 text-[9px] font-bold text-white">
                {selectedInterestedClientIds.length}
              </span>
            )}
          </label>
          <AssigneePicker
            lawyers={filteredClients.filter((c) => c.id !== selectedClientId)}
            selectedIds={selectedInterestedClientIds}
            onChange={setSelectedInterestedClientIds}
            inputName="interestedClientIds"
            placeholder="Adicionar outros clientes interessados…"
          />
        </div>

        <div className="sm:col-span-2">
          <label className={labelCls}>Advogados responsáveis *</label>
          <AssigneePicker
            lawyers={filteredLawyers}
            selectedIds={selectedAssigneeIds}
            onChange={setSelectedAssigneeIds}
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Consultas autenticadas ao PJe usam somente a credencial do usuário que as solicitar.
          </p>
        </div>

      </div>

      {/* ── Step 1: Partes ── */}
      <div data-wizard-step="1" className={`grid gap-4 sm:grid-cols-2 ${step === 1 ? "" : "hidden"}`}>
        <ProcessPartiesEditor
          initial={process?.parties ?? []}
          clients={filteredClients}
          fieldName="partiesJson"
        />
      </div>

      {/* ── Step 2: Jurídico & Financeiro ── */}
      <div data-wizard-step="2" className={`grid gap-4 sm:grid-cols-2 ${step === 2 ? "" : "hidden"}`}>
        <SectionDivider title="Dados jurídicos" />
        <div>
          <label className={labelCls}>Área do direito</label>
          <select name="legalArea" defaultValue={process?.legalArea ?? ""} className={inputCls}>
            <option value="">Selecione...</option>
            {LEGAL_AREAS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>Fase processual</label>
          <select name="phase" value={phase} onChange={(e) => setPhase(e.target.value)} className={inputCls}>
            <option value="">Selecione...</option>
            <option value="CONHECIMENTO">Conhecimento</option>
            <option value="INSTRUCAO">Instrução</option>
            <option value="CUMPRIMENTO">Cumprimento</option>
            <option value="EXECUCAO">Execução</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Risco</label>
          <select name="risk" defaultValue={process?.risk ?? ""} className={inputCls}>
            <option value="">Selecione...</option>
            <option value="MUITO_BAIXO">Muito Baixo</option>
            <option value="BAIXO">Baixo</option>
            <option value="MEDIO">Médio</option>
            <option value="ALTO">Alto</option>
            <option value="MUITO_ALTO">Muito Alto</option>
          </select>
        </div>
        <SectionDivider title="Financeiro" />
        <div>
          <label className={labelCls}>Valor da causa (R$)</label>
          <input
            type="text"
            name="caseValue"
            defaultValue={process?.caseValue != null ? String(process.caseValue) : ""}
            className={inputCls}
            placeholder="Ex: 15000,00"
          />
        </div>
        <div className="flex items-end pb-2.5">
          <label className="flex cursor-pointer items-center gap-2.5">
            <input type="hidden" name="caseValueVisible" value="false" />
            <input
              type="checkbox"
              name="caseValueVisible"
              value="true"
              defaultChecked={process?.caseValueVisible ?? false}
              className="h-4 w-4 rounded accent-brand"
            />
            <span className="text-sm text-slate-700">Exibir valor ao cliente</span>
          </label>
        </div>
        {showJudgment && (
          <div className="sm:col-span-2">
            <label className={labelCls}>Valor da sentença (R$)</label>
            <input
              type="text"
              name="judgmentValue"
              defaultValue={process?.judgmentValue != null ? String(process.judgmentValue) : ""}
              className={inputCls}
              placeholder="Ex: 12000,00"
            />
          </div>
        )}

        <SectionDivider title="Observações" />
        <div className="sm:col-span-2">
          <textarea name="description" rows={3} defaultValue={process?.description ?? ""} className={`${inputCls} resize-none`} placeholder="Anotações sobre o processo..." />
        </div>
      </div>

      {/* ── Step 3: Dados judiciais ── */}
      <div data-wizard-step="3" className={`grid gap-4 sm:grid-cols-2 ${step === 3 ? "" : "hidden"}`}>
        <ProcessJudicialFields value={process?.judicialData} />
        <SectionDivider title="Audiências" />
        <ProcessHearingsEditor initial={process?.hearings ?? EMPTY_PROCESS_HEARINGS} />
      </div>

      {/* ── Step 4: Fonte de dados e monitoramento ── */}
      <div data-wizard-step="4" className={`grid gap-4 sm:grid-cols-2 ${step === 4 ? "" : "hidden"}`}>
        <SectionDivider title="Fonte de dados" />
        <div className="sm:col-span-2 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
          <label className={labelCls}>Fonte de dados deste processo</label>
          <select
            name={process?.juditTrackingActive ? undefined : "dataProviderOverride"}
            disabled={process?.juditTrackingActive}
            value={providerOverride}
            onChange={(event) => {
              const nextOverride = event.target.value as "INHERIT" | "DATAJUD" | "JUDIT";
              setProviderOverride(nextOverride);
              const nextEffective = nextOverride === "INHERIT" ? inheritedProvider : nextOverride;
              if (nextEffective !== "JUDIT") setJuditTrackingRequested(false);
            }}
            className={inputCls}
          >
            <option value="INHERIT">Herdar do cliente / escritório</option>
            <option value="DATAJUD">DataJud (CNJ) somente neste processo</option>
            <option value="JUDIT">Judit somente neste processo</option>
          </select>
          <p className="mt-1 text-xs text-slate-600">
            Fonte que será consultada: <strong>{effectiveProvider === "JUDIT" ? "Judit" : "DataJud"}</strong>.
            {process?.juditTrackingActive
              ? " O monitoramento permanente está ativo e bloqueia mudanças de fonte."
              : " O monitoramento diário é opcional e exige confirmação."}
          </p>
        </div>
        {process?.juditTrackingActive && (
          <input type="hidden" name="dataProviderOverride" value={providerOverride} />
        )}
        {effectiveProvider === "JUDIT" && (
          <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
            {process?.juditTrackingActive ? (
              <>
                <input type="hidden" name="juditTrackingRequested" value="on" />
                <p className="text-sm font-semibold text-amber-900">Monitoramento Judit permanente ativo</p>
                <p className="mt-1 text-xs text-amber-800">Não pode ser desativado. A fonte e o número deste processo ficam bloqueados para preservar a assinatura recorrente.</p>
              </>
            ) : (
              <>
                <label className="flex cursor-pointer items-start gap-2.5 text-sm font-medium text-amber-900">
                  <input
                    type="checkbox"
                    name="juditTrackingRequested"
                    checked={juditTrackingRequested}
                    onChange={(event) => setJuditTrackingRequested(event.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-amber-700"
                  />
                  <span>Ativar monitoramento diário da Judit para este processo</span>
                </label>
                <p className="mt-1 pl-6 text-xs text-amber-800">Será exibida uma confirmação antes da ativação. Depois de ativo, não poderá ser desativado e poderá gerar cobranças recorrentes.</p>
              </>
            )}
          </div>
        )}
      </div>

      {/* Erro do servidor */}
      {errorMsg && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {errorMsg}
        </div>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-between pt-5">
        {step > 0 ? (
          <button
            type="button"
            onClick={() => setStep((s) => s - 1)}
            disabled={submitting}
            className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-darkline px-4 py-2.5 text-sm font-semibold text-slate-600 dark:text-slate-300 transition hover:bg-slate-50 dark:hover:bg-darkpanel disabled:opacity-50"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
            Voltar
          </button>
        ) : (
          <div />
        )}
        {step < 4 ? (
          <button
            key="btn-next"
            type="button"
            onClick={(e) => tryAdvance(e.currentTarget.form)}
            className="flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
          >
            Próximo
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
          </button>
        ) : (
          <button
            key="btn-submit"
            type="submit"
            disabled={submitting}
            className="flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-50"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>
            {submitting
              ? (process ? "Salvando..." : "Criando...")
              : (process ? "Salvar alterações" : "Criar processo")}
          </button>
        )}
      </div>
      <AppModal
        open={trackingConfirmationOpen}
        title="Ativar monitoramento Judit permanente?"
        onClose={() => {
          setTrackingConfirmationOpen(false);
          setPendingFormData(null);
        }}
        size="md"
      >
        <div className="space-y-4 text-sm text-slate-700">
          <p>A Judit fará consultas recorrentes diárias para este processo. Isso pode gerar cobranças na sua API paga.</p>
          <p className="font-semibold text-red-700">Depois de ativado, o monitoramento não poderá ser desativado. O número e a fonte deste processo também ficarão bloqueados.</p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setTrackingConfirmationOpen(false);
                setPendingFormData(null);
              }}
              className="rounded-lg border border-slate-200 px-4 py-2 font-medium"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                const fd = pendingFormData;
                setTrackingConfirmationOpen(false);
                setPendingFormData(null);
                if (fd) void saveProcess(fd);
              }}
              className="rounded-lg bg-amber-700 px-4 py-2 font-semibold text-white hover:bg-amber-800"
            >
              Confirmar ativação permanente
            </button>
          </div>
        </div>
      </AppModal>
    </form>
  );
}

/* ── Empty state ── */

function EmptyState({ canEdit, empty }: { canEdit: boolean; empty: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2 py-16 text-center">
      <FolderEmptyIcon />
      {empty ? (
        <>
          <p className="text-sm font-medium text-slate-500">Nenhum processo cadastrado</p>
          {canEdit && <p className="text-xs text-slate-400">Clique em &ldquo;Novo processo&rdquo; para começar</p>}
        </>
      ) : (
        <>
          <p className="text-sm font-medium text-slate-500">Nenhum processo encontrado</p>
          <p className="text-xs text-slate-400">Tente outros termos de busca</p>
        </>
      )}
    </div>
  );
}

/* ── Shared styles ── */
const inputCls = "mt-1 w-full rounded-xl border border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none transition focus:border-brand focus:bg-white dark:focus:bg-darkbg focus:ring-2 focus:ring-brand/10";
const labelCls = "block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400";

/* ── Icons ── */
function PlusIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>; }
function CrossArrowsIcon() { return <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor"><path d="m9.01 14-4 4 4 4v-3H16v-2H9.01v-3ZM21 6l-4-4v3h-6.99v2H17v3l4-4Z" /></svg>; }
function UploadIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m17 8-5-5-5 5M12 3v12" /></svg>; }
function EditIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" /></svg>; }
function TrashIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" /></svg>; }
function EyeIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>; }
function FolderIcon() { return <svg className="h-4 w-4 text-brand" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" /></svg>; }
function FolderEmptyIcon() { return <svg className="h-10 w-10 text-slate-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" /></svg>; }
function SearchIcon({ className }: { className?: string }) { return <svg className={`h-4 w-4 ${className ?? ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>; }
function UserSearchIcon({ className }: { className?: string }) { return <svg className={`h-4 w-4 ${className ?? ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="10" cy="8" r="4" /><path d="M2 20c0-3.3 3.6-6 8-6" /><circle cx="19" cy="19" r="3" /><path d="m21.5 21.5-1.5-1.5" /></svg>; }
function HashIcon() { return <svg className="h-3 w-3 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18" /></svg>; }
function PersonIcon() { return <svg className="h-3 w-3 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" /></svg>; }
function BriefcaseIcon({ className }: { className?: string }) { return <svg className={`h-3 w-3 text-slate-400 ${className ?? ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" /><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" /></svg>; }
function StepsIcon() { return <svg className="h-3 w-3 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M3 12h4l3-9 4 18 3-9h4" /></svg>; }
function ClockIcon() { return <svg className="h-3 w-3 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>; }
function ScaleIcon() { return <svg className="h-3 w-3 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v18M3 9l9-6 9 6M5 19h14M7 14l-3 5M17 14l3 5M7 14h10" /></svg>; }
function LayersIcon() { return <svg className="h-3 w-3 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 2 2 7l10 5 10-5-10-5z" /><path d="M2 17l10 5 10-5" /><path d="M2 12l10 5 10-5" /></svg>; }

/* ── CPF / CNPJ mask ── */

export function maskCpfCnpj(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 14);
  const n = d.length;
  if (n <= 11) {
    if (n <= 3) return d;
    if (n <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
    if (n <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  }
  if (n <= 2) return d;
  if (n <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (n <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (n <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

export { fmtBRL, PHASE_LABELS, RISK_LABELS, RISK_COLORS, LEGAL_AREAS, JUDGMENT_PHASES };

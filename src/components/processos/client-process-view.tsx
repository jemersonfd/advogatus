"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { StepDetailModal, type StepDocumentItem } from "@/components/processos/step-detail-modal";
import { formatProcessMoneyBRL } from "@/lib/process-money";

export type ClientStepItem = {
  id: string;
  title: string;
  description: string | null;
  occurredAt: string;
  visibleToClient: boolean;
  sortOrder: number;
  documents: StepDocumentItem[];
  /** "MANUAL", "DATAJUD" ou "JUDIT". */
  source: string;
};

export type ClientProcessItem = {
  id: string;
  title: string;
  number: string | null;
  status: string;
  assigneeNames: string[];
  createdAt: string;
  caseValue: string | null;
  phase: string | null;
  legalArea: string | null;
  tribunal: string | null;
  vara: string | null;
  lastDatajudSyncAt: string | null;
  lastSyncProvider: "DATAJUD" | "JUDIT" | null;
  lastProviderSyncAt: string | null;
  providerMetadata: Record<string, string>;
  steps: ClientStepItem[];
};

export type ClientProcessSummary = {
  id: string;
  title: string;
  number: string | null;
  status: string;
  assigneeNames: string[];
  createdAt: string;
  legalArea: string | null;
  phase: string | null;
  tribunal: string | null;
  vara: string | null;
  parties: { pole: "ACTIVE" | "PASSIVE"; name: string }[];
  stepCount: number;
  lastStepAt: string | null;
};

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Em andamento",
  CLOSED: "Encerrado",
  ARCHIVED: "Arquivado",
};

const STATUS_COLORS: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700",
  CLOSED: "bg-slate-100 text-slate-600",
  ARCHIVED: "bg-amber-50 text-amber-700",
};

const PHASE_LABELS: Record<string, string> = {
  CONHECIMENTO: "Conhecimento",
  INSTRUCAO: "Instrução",
  CUMPRIMENTO: "Cumprimento",
  EXECUCAO: "Execução",
};

const LEGAL_AREA_LABELS: Record<string, string> = {
  CIVIL: "Cível",
  CRIMINAL: "Criminal / Penal",
  TRABALHISTA: "Trabalhista",
  TRIBUTARIO: "Tributário / Fiscal",
  FAMILIA: "Família e Sucessões",
  EMPRESARIAL: "Empresarial / Societário",
  ADMINISTRATIVO: "Administrativo",
  AMBIENTAL: "Ambiental",
  IMOBILIARIO: "Imobiliário",
  PREVIDENCIARIO: "Previdenciário",
  CONSUMIDOR: "Consumidor",
  DIGITAL: "Digital / Tecnologia",
};


function fmtBRL(value: string) {
  return formatProcessMoneyBRL(value);
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function csvEscape(value: string): string {
  if (/[";\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function safeFilename(s: string) {
  return s.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80) || "processo";
}

function exportStepsToCsv(proc: ClientProcessItem, steps: ClientStepItem[]) {
  const header = ["Data", "Origem", "Título", "Descrição"];
  const rows = steps.map((s) => [
    fmtDate(s.occurredAt),
    s.source === "DATAJUD" ? "DataJud" : s.source === "JUDIT" ? "Judit" : "Manual",
    s.title,
    s.description ?? "",
  ]);
  const csv = [header, ...rows]
    .map((r) => r.map((c) => csvEscape(String(c))).join(";"))
    .join("\r\n");
  // BOM so Excel reconhece UTF-8
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const base = proc.number ? safeFilename(proc.number) : safeFilename(proc.title);
  downloadBlob(blob, `movimentacoes_${base}.csv`);
}

function exportStepsToPdf(proc: ClientProcessItem, steps: ClientStepItem[]) {
  const win = window.open("", "_blank", "width=900,height=700");
  if (!win) return;
  const escape = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const itemsHtml = steps
    .map(
      (s) => `
      <tr>
        <td class="date">${escape(fmtDate(s.occurredAt))}</td>
         <td><span class="badge ${s.source === "MANUAL" ? "manual" : "datajud"}">${
           s.source === "DATAJUD" ? "DataJud" : s.source === "JUDIT" ? "Judit" : "Manual"
        }</span></td>
        <td>
          <div class="title">${escape(s.title)}</div>
          ${s.description ? `<div class="desc">${escape(s.description)}</div>` : ""}
        </td>
      </tr>`
    )
    .join("");
  const subtitle = [
    proc.number ? `Nº ${proc.number}` : null,
    proc.tribunal ?? null,
    proc.vara ?? null,
  ]
    .filter(Boolean)
    .join(" · ");
  const sourceLabel = proc.lastSyncProvider === "JUDIT" ? "Judit" : "DataJud";
  const lastSync = proc.lastProviderSyncAt
    ? `Última atualização ${sourceLabel}: ${fmtDateTime(proc.lastProviderSyncAt)}`
    : "Sem sincronização registrada.";
  win.document.write(`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>Movimentações - ${escape(proc.title)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, "Segoe UI", Roboto, sans-serif; color: #1e293b; padding: 32px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .sub { color: #64748b; font-size: 12px; margin-bottom: 4px; }
  .meta { color: #6366f1; font-size: 11px; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; vertical-align: top; padding: 8px 10px; border-bottom: 1px solid #e2e8f0; font-size: 12px; }
  th { background: #f8fafc; color: #475569; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; }
  td.date { white-space: nowrap; color: #475569; width: 110px; }
  .title { font-weight: 600; color: #0f172a; }
  .desc { margin-top: 4px; color: #475569; white-space: pre-wrap; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 600; }
  .badge.manual { background: #ecfeff; color: #0e7490; }
  .badge.datajud { background: #eef2ff; color: #4338ca; }
  .footer { margin-top: 16px; color: #94a3b8; font-size: 10px; }
  @media print { body { padding: 16px; } }
</style>
</head>
<body>
  <h1>${escape(proc.title)}</h1>
  ${subtitle ? `<div class="sub">${escape(subtitle)}</div>` : ""}
  <div class="meta">${escape(lastSync)}</div>
  <table>
    <thead>
      <tr><th>Data</th><th>Origem</th><th>Movimentação</th></tr>
    </thead>
    <tbody>${itemsHtml || `<tr><td colspan="3" style="color:#94a3b8;text-align:center;padding:24px;">Nenhuma movimentação para exportar.</td></tr>`}</tbody>
  </table>
  <div class="footer">Gerado em ${escape(fmtDateTime(new Date().toISOString()))}</div>
  <script>window.onload = () => { window.focus(); window.print(); };</script>
</body>
</html>`);
  win.document.close();
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function partyStrSummary(parties: { pole: string; name: string }[]): string {
  const active = parties.filter((p) => p.pole === "ACTIVE").map((p) => p.name).join(", ");
  const passive = parties.filter((p) => p.pole === "PASSIVE").map((p) => p.name).join(", ");
  if (active && passive) return `${active} × ${passive}`;
  if (active) return active;
  if (passive) return passive;
  return "—";
}

function buildSummaryRows(list: ClientProcessSummary[]): string {
  if (list.length === 0) {
    return `<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:16px;">Nenhum processo nesta categoria.</td></tr>`;
  }
  return list.map((p) => {
    const courtVara = [p.tribunal, p.vara].filter(Boolean).join(" · ") || "—";
    const areaLabel = p.legalArea ? (LEGAL_AREA_LABELS[p.legalArea] ?? p.legalArea) : "—";
    const phaseLabel = p.phase ? (PHASE_LABELS[p.phase] ?? p.phase) : "—";
    const dateStr = new Date(p.createdAt).toLocaleDateString("pt-BR");
    return `
      <tr>
        <td class="mono">${escapeHtml(p.number ?? "—")}</td>
        <td>${escapeHtml(dateStr)}</td>
        <td>${escapeHtml(courtVara)}</td>
        <td>${escapeHtml(partyStrSummary(p.parties))}</td>
        <td>${escapeHtml(areaLabel)}</td>
        <td>${escapeHtml(phaseLabel)}</td>
      </tr>`;
  }).join("");
}

function exportAllProcessesToPdf(
  processes: ClientProcessSummary[],
  clientName: string,
  officeName: string,
) {
  const win = window.open("", "_blank", "width=960,height=700");
  if (!win) return;

  const now = new Date();
  const monthYear = now.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const generatedAt = now.toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });

  const actives = processes.filter((p) => p.status === "ACTIVE");
  const others = processes.filter((p) => p.status !== "ACTIVE");

  win.document.write(`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>Relatório de Processos — ${escapeHtml(clientName || "Cliente")}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, "Segoe UI", Roboto, sans-serif; color: #1e293b; background: white; }
  .header { background: #0f172a; color: white; padding: 32px 40px; }
  .header-top { display: flex; justify-content: space-between; align-items: flex-start; }
  .header h1 { font-size: 20px; font-weight: 700; letter-spacing: -0.3px; }
  .header .tagline { margin-top: 4px; font-size: 12px; color: #94a3b8; }
  .header-date { text-align: right; font-size: 11px; color: #64748b; text-transform: capitalize; }
  .meta-bar { display: flex; gap: 48px; margin-top: 20px; padding-top: 20px; border-top: 1px solid #1e293b; }
  .meta-block .label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.12em; color: #64748b; margin-bottom: 3px; }
  .meta-block .value { font-size: 13px; font-weight: 600; color: white; }
  .content { padding: 32px 40px; }
  .summary { display: flex; gap: 16px; margin-bottom: 32px; }
  .stat-box { flex: 1; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px 20px; }
  .stat-box .count { font-size: 30px; font-weight: 800; line-height: 1; margin-bottom: 4px; }
  .stat-box .count.active { color: #059669; }
  .stat-box .count.closed { color: #64748b; }
  .stat-box .count.total { color: #0f172a; }
  .stat-box .stat-label { font-size: 10px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.1em; }
  .section { margin-bottom: 28px; }
  .section-title { font-size: 11px; text-transform: uppercase; letter-spacing: 0.12em; color: #475569; font-weight: 700; padding: 8px 0; border-bottom: 2px solid #e2e8f0; margin-bottom: 0; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; padding: 9px 12px; background: #f8fafc; font-size: 9px; text-transform: uppercase; letter-spacing: 0.1em; color: #64748b; font-weight: 700; border-bottom: 1px solid #e2e8f0; }
  td { padding: 9px 12px; font-size: 11px; border-bottom: 1px solid #f1f5f9; vertical-align: top; line-height: 1.4; }
  td.mono { font-family: "Courier New", monospace; font-size: 10px; color: #475569; white-space: nowrap; }
  tr:last-child td { border-bottom: none; }
  .footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid #e2e8f0; text-align: right; font-size: 9px; color: #94a3b8; }
  @media print {
    body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    .header { background: #0f172a !important; -webkit-print-color-adjust: exact; }
    .section { break-inside: avoid; }
  }
</style>
</head>
<body>
  <div class="header">
    <div class="header-top">
      <div>
        <h1>Relatório de Processos Judiciais</h1>
        <div class="tagline">Documento confidencial · Uso restrito</div>
      </div>
      <div class="header-date">${escapeHtml(monthYear)}</div>
    </div>
    <div class="meta-bar">
      <div class="meta-block">
        <div class="label">Preparado por</div>
        <div class="value">${escapeHtml(officeName || "—")}</div>
      </div>
      <div class="meta-block">
        <div class="label">Preparado para</div>
        <div class="value">${escapeHtml(clientName || "—")}</div>
      </div>
    </div>
  </div>
  <div class="content">
    <div class="summary">
      <div class="stat-box"><div class="count active">${actives.length}</div><div class="stat-label">Em andamento</div></div>
      <div class="stat-box"><div class="count closed">${others.length}</div><div class="stat-label">Encerrados / Arquivados</div></div>
      <div class="stat-box"><div class="count total">${processes.length}</div><div class="stat-label">Total de processos</div></div>
    </div>
    <div class="section">
      <div class="section-title">Processos em andamento (${actives.length})</div>
      <table>
        <thead><tr><th>Nº do processo</th><th>Abertura</th><th>Tribunal / Vara</th><th>Partes</th><th>Área</th><th>Fase</th></tr></thead>
        <tbody>${buildSummaryRows(actives)}</tbody>
      </table>
    </div>
    <div class="section">
      <div class="section-title">Processos encerrados / arquivados (${others.length})</div>
      <table>
        <thead><tr><th>Nº do processo</th><th>Abertura</th><th>Tribunal / Vara</th><th>Partes</th><th>Área</th><th>Fase</th></tr></thead>
        <tbody>${buildSummaryRows(others)}</tbody>
      </table>
    </div>
    <div class="footer">Gerado em ${escapeHtml(generatedAt)}</div>
  </div>
  <script>window.onload = () => { window.focus(); window.print(); };</script>
</body>
</html>`);
  win.document.close();
}

export function ClientProcessView({
  processes,
  officeName = "",
  clientName = "",
}: {
  processes: ClientProcessSummary[];
  officeName?: string;
  clientName?: string;
}) {
  const router = useRouter();

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          disabled={processes.length === 0}
          onClick={() => exportAllProcessesToPdf(processes, clientName, officeName)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
        >
          <DownloadIcon />
          Exportar processos
        </button>
      </div>
      {processes.length === 0 ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-col items-center gap-3 py-20 text-center">
            <ProcessEmptyIcon />
            <p className="text-base font-semibold text-slate-700 dark:text-zinc-200">Nenhum processo encontrado</p>
            <p className="max-w-xs text-sm text-slate-400">
              Você ainda não possui nenhum processo vinculado. Entre em contato com seu escritório para mais informações.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {processes.map((p) => (
        <div
          key={p.id}
          role="button"
          tabIndex={0}
          onClick={() => router.push(`/dashboard/processos/cliente/${p.id}`)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              router.push(`/dashboard/processos/cliente/${p.id}`);
            }
          }}
          className="flex cursor-pointer flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
        >
          {/* Topo: título + status */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
                <FolderIcon />
              </div>
              <span className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 dark:text-zinc-100">
                {p.title}
              </span>
            </div>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_COLORS[p.status] ?? "bg-slate-100 text-slate-600"}`}>
              {STATUS_LABELS[p.status] ?? p.status}
            </span>
          </div>

          {/* Metadados */}
          <div className="flex flex-col gap-1">
            {p.number && (
              <p className="font-mono text-xs text-slate-500 dark:text-zinc-400">Nº {p.number}</p>
            )}
            {p.assigneeNames.length > 0 && (
              <p className="truncate text-xs text-slate-400 dark:text-zinc-500">
                Responsável: {p.assigneeNames.join(", ")}
              </p>
            )}
            {p.legalArea && (
              <p className="text-xs text-slate-400 dark:text-zinc-500">
                {LEGAL_AREA_LABELS[p.legalArea] ?? p.legalArea}
              </p>
            )}
            {p.phase && (
              <p className="text-xs text-slate-400 dark:text-zinc-500">
                Fase: {PHASE_LABELS[p.phase] ?? p.phase}
              </p>
            )}
          </div>

          {/* Rodapé: movimentações + data */}
          <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-400 dark:border-zinc-800 dark:text-zinc-500">
            <span>{p.stepCount} {p.stepCount === 1 ? "movimentação" : "movimentações"}</span>
            <span>
              {p.lastStepAt
                ? `Última: ${new Date(p.lastStepAt).toLocaleDateString("pt-BR")}`
                : `Aberto: ${new Date(p.createdAt).toLocaleDateString("pt-BR")}`}
            </span>
          </div>
        </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProcessCard({ proc }: { proc: ClientProcessItem }) {
  const [openStep, setOpenStep] = useState<ClientStepItem | null>(null);
  const [from, setFrom] = useState<string>("");
  const [to, setTo] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [exportOpen, setExportOpen] = useState(false);

  const sortedSteps = useMemo(
    () => [...proc.steps].sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()),
    [proc.steps]
  );

  const filteredSteps = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromTs = from ? new Date(from + "T00:00:00").getTime() : null;
    const toTs = to ? new Date(to + "T23:59:59").getTime() : null;
    return sortedSteps.filter((s) => {
      const t = new Date(s.occurredAt).getTime();
      if (fromTs !== null && t < fromTs) return false;
      if (toTs !== null && t > toTs) return false;
      if (q) {
        const hay = `${s.title} ${s.description ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sortedSteps, from, to, search]);

  const hasFilters = from !== "" || to !== "" || search.trim() !== "";

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Header */}
      <div className="border-b border-slate-100 px-6 py-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold text-slate-900">{proc.title}</h2>
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_COLORS[proc.status] ?? "bg-slate-100 text-slate-600"}`}>
            {STATUS_LABELS[proc.status] ?? proc.status}
          </span>
        </div>
        {proc.number && (
          <p className="mt-1 font-mono text-sm text-slate-500">Nº {proc.number}</p>
        )}
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
          <span>Aberto em {new Date(proc.createdAt).toLocaleDateString("pt-BR")}</span>
          {proc.assigneeNames.length > 0 && (
            <span>Responsável: {proc.assigneeNames.join(", ")}</span>
          )}
          {proc.legalArea && <span>{LEGAL_AREA_LABELS[proc.legalArea] ?? proc.legalArea}</span>}
          {proc.phase && <span>Fase: {PHASE_LABELS[proc.phase] ?? proc.phase}</span>}
          {(proc.tribunal || proc.vara) && (
            <span>{[proc.tribunal, proc.vara].filter(Boolean).join(" · ")}</span>
          )}
          {proc.caseValue !== null && proc.caseValue !== undefined && (
            <span>Valor da causa: {fmtBRL(proc.caseValue)}</span>
          )}
        </div>

        {/* Fonte e última atualização */}
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-indigo-50/70 px-3 py-2 text-xs text-indigo-700">
          <SyncIcon />
          {proc.lastProviderSyncAt ? (
            <span>
              <strong className="font-semibold">Última atualização {proc.lastSyncProvider === "JUDIT" ? "Judit" : "DataJud"}</strong> em {fmtDateTime(proc.lastProviderSyncAt)}
            </span>
          ) : (
            <span>Este processo ainda não foi sincronizado.</span>
          )}
        </div>
        {Object.keys(proc.providerMetadata).length > 0 && (
          <div className="mt-3 grid gap-x-4 gap-y-1 text-xs text-slate-500 sm:grid-cols-2">
            {Object.entries(proc.providerMetadata).map(([label, value]) => (
              <span key={label}><strong className="font-semibold text-slate-600">{label}:</strong> {label === "Ajuizamento" || label === "Distribuição" ? fmtDate(value) : value}</span>
            ))}
          </div>
        )}
      </div>

      {/* Toolbar: filters + export */}
      <div className="border-b border-slate-100 bg-slate-50/60 px-6 py-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">De</label>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="mt-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">Até</label>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="mt-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10"
              />
            </div>

            <div className="min-w-[180px] flex-1">
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">Buscar</label>
              <div className="relative mt-1">
                <SearchIcon className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Texto na movimentação…"
                  className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-700 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10"
                />
              </div>
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setFrom("");
                  setTo("");
                  setSearch("");
                }}
                className="rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-brand"
              >
                Limpar filtros
              </button>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((o) => !o)}
              onBlur={() => setTimeout(() => setExportOpen(false), 150)}
              disabled={filteredSteps.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <DownloadIcon />
              Exportar movimentações
              <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
            </button>
            {exportOpen && (
              <div className="absolute right-0 z-10 mt-1 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setExportOpen(false);
                    exportStepsToPdf(proc, filteredSteps);
                  }}
                  className="block w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
                >
                  Baixar como PDF
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setExportOpen(false);
                    exportStepsToCsv(proc, filteredSteps);
                  }}
                  className="block w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
                >
                  Baixar como CSV
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Timeline */}
      <div className="px-6 py-5">
        <div className="mb-4 flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Movimentações</p>
          <p className="text-xs text-slate-400">
            {filteredSteps.length} de {sortedSteps.length}
          </p>
        </div>

        {sortedSteps.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-slate-200 py-8 text-center">
            <p className="text-sm text-slate-400">Nenhuma atualização disponível no momento</p>
          </div>
        ) : filteredSteps.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-slate-200 py-8 text-center">
            <p className="text-sm text-slate-400">Nenhuma movimentação corresponde aos filtros aplicados</p>
          </div>
        ) : (
          <ol className="relative border-l border-slate-200 pl-6 space-y-5">
            {filteredSteps.map((step) => {
              const isDatajud = step.source === "DATAJUD" || step.source === "JUDIT";
              return (
                <li key={step.id} className="relative">
                  <span
                    className={`absolute -left-[25px] flex h-4 w-4 items-center justify-center rounded-full border-2 border-white ring-1 ${
                      isDatajud ? "bg-indigo-500 ring-indigo-500/30" : "bg-brand ring-brand/30"
                    }`}
                  />
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setOpenStep(step)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpenStep(step); } }}
                    className="cursor-pointer rounded-xl bg-slate-50 p-4 transition hover:bg-white hover:shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-800">{step.title}</p>
                          {isDatajud ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-600">
                              {step.source === "JUDIT" ? "Judit" : "DataJud"}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-semibold text-cyan-700">
                              Manual
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400">{fmtDate(step.occurredAt)}</p>
                        {step.description && (
                          <p className="mt-2 text-sm text-slate-600 whitespace-pre-wrap">{step.description}</p>
                        )}
                      </div>
                      {step.documents.length > 0 && (
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600" title={`${step.documents.length} documento(s)`}>
                          📎 {step.documents.length}
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <StepDetailModal
        open={!!openStep}
        onClose={() => setOpenStep(null)}
        step={openStep}
        canUpload={false}
      />
    </div>
  );
}

function FolderIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function ProcessEmptyIcon() {
  return (
    <svg className="h-12 w-12 text-slate-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round">
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
      <path d="M9 12h6M9 16h4" />
    </svg>
  );
}

function SyncIcon() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12a9 9 0 11-3-6.7" />
      <path d="M21 4v5h-5" />
    </svg>
  );
}

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
}

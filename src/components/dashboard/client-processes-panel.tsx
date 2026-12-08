"use client";

import Link from "next/link";
import { ClientProcessMatcher } from "@/components/dashboard/client-process-matcher";

type AssigneeName = string;

export type ClientProcessPanelItem = {
  id: string;
  title: string;
  number: string | null;
  status: string;
  phase: string | null;
  legalArea: string | null;
  tribunal: string | null;
  vara: string | null;
  assigneeNames: AssigneeName[];
  parties: { pole: "ACTIVE" | "PASSIVE"; name: string }[];
  createdAt: string;
  stepCount: number;
};

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Ativo",
  CLOSED: "Encerrado",
  ARCHIVED: "Arquivado",
};

const STATUS_BUBBLE: Record<string, string> = {
  ACTIVE:
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  CLOSED:
    "bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300",
  ARCHIVED:
    "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
};

const PHASE_LABEL: Record<string, string> = {
  CONHECIMENTO: "Conhecimento",
  INSTRUCAO: "Instrução",
  CUMPRIMENTO: "Cumprimento",
  EXECUCAO: "Execução",
};

const LEGAL_AREA_LABEL: Record<string, string> = {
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

function fmtDate(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

function fmtDateShort(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR");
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

function escape(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function partyStr(parties: { pole: string; name: string }[]): string {
  const active = parties.filter((p) => p.pole === "ACTIVE").map((p) => p.name).join(", ");
  const passive = parties.filter((p) => p.pole === "PASSIVE").map((p) => p.name).join(", ");
  if (active && passive) return `${active} × ${passive}`;
  if (active) return active;
  if (passive) return passive;
  return "—";
}

function buildProcessRows(processes: ClientProcessPanelItem[]): string {
  if (processes.length === 0) {
    return `<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:16px;">Nenhum processo nesta categoria.</td></tr>`;
  }
  return processes.map((p) => {
    const courtVara = [p.tribunal, p.vara].filter(Boolean).join(" · ") || "—";
    const area = p.legalArea ? (LEGAL_AREA_LABEL[p.legalArea] ?? p.legalArea) : "—";
    const phase = p.phase ? (PHASE_LABEL[p.phase] ?? p.phase) : "—";
    return `
      <tr>
        <td class="mono">${escape(p.number ?? "—")}</td>
        <td>${escape(fmtDateShort(p.createdAt))}</td>
        <td>${escape(courtVara)}</td>
        <td>${escape(partyStr(p.parties))}</td>
        <td>${escape(area)}</td>
        <td>${escape(phase)}</td>
      </tr>`;
  }).join("");
}

function exportProcessesToPdf(
  processes: ClientProcessPanelItem[],
  clientName: string,
  officeName: string,
) {
  const win = window.open("", "_blank", "width=960,height=700");
  if (!win) return;

  const now = new Date();
  const monthYear = now.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const generatedAt = fmtDateTime(now.toISOString());

  const actives = processes.filter((p) => p.status === "ACTIVE");
  const others = processes.filter((p) => p.status !== "ACTIVE");

  const activeRows = buildProcessRows(actives);
  const otherRows = buildProcessRows(others);

  win.document.write(`<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>Relatório de Processos — ${escape(clientName)}</title>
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
  .badge { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 9px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; }
  .badge-active { background: #d1fae5; color: #065f46; }
  .badge-closed { background: #f1f5f9; color: #64748b; }
  @media print {
    body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    .header { background: #0f172a !important; -webkit-print-color-adjust: exact; }
    .section { break-inside: avoid; }
    .stat-box { break-inside: avoid; }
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
      <div class="header-date">${escape(monthYear)}</div>
    </div>
    <div class="meta-bar">
      <div class="meta-block">
        <div class="label">Preparado por</div>
        <div class="value">${escape(officeName || "—")}</div>
      </div>
      <div class="meta-block">
        <div class="label">Preparado para</div>
        <div class="value">${escape(clientName)}</div>
      </div>
    </div>
  </div>

  <div class="content">
    <div class="summary">
      <div class="stat-box">
        <div class="count active">${actives.length}</div>
        <div class="stat-label">Em andamento</div>
      </div>
      <div class="stat-box">
        <div class="count closed">${others.length}</div>
        <div class="stat-label">Encerrados / Arquivados</div>
      </div>
      <div class="stat-box">
        <div class="count total">${processes.length}</div>
        <div class="stat-label">Total de processos</div>
      </div>
    </div>

    <div class="section">
      <div class="section-title">Processos em andamento (${actives.length})</div>
      <table>
        <thead>
          <tr>
            <th>Nº do processo</th>
            <th>Abertura</th>
            <th>Tribunal / Vara</th>
            <th>Partes</th>
            <th>Área</th>
            <th>Fase</th>
          </tr>
        </thead>
        <tbody>${activeRows}</tbody>
      </table>
    </div>

    <div class="section">
      <div class="section-title">Processos encerrados / arquivados (${others.length})</div>
      <table>
        <thead>
          <tr>
            <th>Nº do processo</th>
            <th>Abertura</th>
            <th>Tribunal / Vara</th>
            <th>Partes</th>
            <th>Área</th>
            <th>Fase</th>
          </tr>
        </thead>
        <tbody>${otherRows}</tbody>
      </table>
    </div>

    <div class="footer">Gerado em ${escape(generatedAt)}</div>
  </div>

  <script>window.onload = () => { window.focus(); window.print(); };</script>
</body>
</html>`);
  win.document.close();
}

export function ClientProcessesPanel({
  processes,
  clientName,
  officeName,
  clientId,
}: {
  processes: ClientProcessPanelItem[];
  clientName: string;
  officeName: string;
  clientId?: string;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 dark:border-zinc-800">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Processos
          </h2>
          <p className="mt-0.5 text-sm text-slate-400 dark:text-zinc-500">
            {processes.length}{" "}
            {processes.length === 1 ? "processo vinculado" : "processos vinculados"}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {clientId && <ClientProcessMatcher clientId={clientId} clientName={clientName} />}
          <button
            type="button"
            disabled={processes.length === 0}
            onClick={() => exportProcessesToPdf(processes, clientName, officeName)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <DownloadIcon />
            Exportar processos
          </button>
          <Link
            href="/dashboard/processos"
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-800 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            Ver todos
            <ArrowRightIcon />
          </Link>
        </div>
      </div>

      {processes.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-sky-400 dark:bg-sky-500/10">
            <EmptyIcon />
          </div>
          <p className="text-sm font-medium text-slate-700 dark:text-zinc-200">
            Nenhum processo vinculado
          </p>
          <p className="max-w-xs text-xs text-slate-400 dark:text-zinc-500">
            Cadastre processos pela aba{" "}
            <Link
              href="/dashboard/processos"
              className="font-medium text-sky-600 underline-offset-2 hover:underline dark:text-sky-400"
            >
              Processos
            </Link>{" "}
            do menu principal e vincule este cliente.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
          {processes.map((p) => {
            const statusLabel = STATUS_LABEL[p.status] ?? p.status;
            const statusBubble =
              STATUS_BUBBLE[p.status] ??
              "bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300";
            const phaseLabel = p.phase ? (PHASE_LABEL[p.phase] ?? p.phase) : null;

            const meta = [
              phaseLabel,
              p.legalArea ? (LEGAL_AREA_LABEL[p.legalArea] ?? p.legalArea) : null,
              p.tribunal,
              p.vara ? `Vara: ${p.vara}` : null,
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <li key={p.id}>
                <Link
                  href={`/dashboard/processos/${p.id}${clientId ? `?from=${clientId}` : ""}`}
                  className="flex flex-col gap-2 px-6 py-4 transition hover:bg-slate-50 sm:flex-row sm:items-start sm:gap-4 dark:hover:bg-zinc-800/50"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {p.number && (
                        <span className="font-mono text-xs font-medium text-slate-500 dark:text-zinc-400">
                          {p.number}
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusBubble}`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <p className="truncate text-sm font-semibold text-slate-800 dark:text-zinc-100">
                      {p.title}
                    </p>

                    {meta && (
                      <p className="truncate text-xs text-slate-400 dark:text-zinc-500">
                        {meta}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                      {p.assigneeNames.length > 0 ? (
                        p.assigneeNames.map((name) => (
                          <span
                            key={name}
                            className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-zinc-800 dark:text-zinc-300"
                          >
                            {name}
                          </span>
                        ))
                      ) : (
                        <span className="text-[10px] text-slate-400 dark:text-zinc-500">
                          Sem responsável atribuído
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end">
                    <span className="text-[11px] text-slate-400 dark:text-zinc-500">
                      {fmtDate(p.createdAt)}
                    </span>
                    {p.stepCount > 0 && (
                      <span className="text-[10px] text-slate-400 dark:text-zinc-500">
                        {p.stepCount}{" "}
                        {p.stepCount === 1 ? "movimentação" : "movimentações"}
                      </span>
                    )}
                    <ChevronIcon />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function DownloadIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12h14M12 5l7 7-7 7" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg
      className="h-4 w-4 text-slate-300 dark:text-zinc-600"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 18l6-6-6-6" />
    </svg>
  );
}

function EmptyIcon() {
  return (
    <svg
      className="h-7 w-7"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 0 0 2.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 0 0-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25Z" />
    </svg>
  );
}

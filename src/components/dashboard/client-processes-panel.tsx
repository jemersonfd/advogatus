import Link from "next/link";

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

function fmtDate(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function ClientProcessesPanel({
  processes,
}: {
  processes: ClientProcessPanelItem[];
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
        <Link
          href="/dashboard/processos"
          className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-800 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
        >
          Ver todos
          <ArrowRightIcon />
        </Link>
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
              p.legalArea,
              p.tribunal,
              p.vara ? `Vara: ${p.vara}` : null,
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <li key={p.id}>
                <Link
                  href={`/dashboard/processos/${p.id}`}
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

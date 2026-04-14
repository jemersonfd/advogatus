import { type StepItem } from "./process-detail";

export type ClientProcessItem = {
  id: string;
  title: string;
  number: string | null;
  status: string;
  assignedToName: string | null;
  createdAt: string;
  steps: StepItem[];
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

export function ClientProcessView({ processes }: { processes: ClientProcessItem[] }) {
  if (processes.length === 0) {
    return (
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col items-center gap-3 py-20 text-center">
          <ProcessEmptyIcon />
          <p className="text-base font-semibold text-slate-700">Nenhum processo encontrado</p>
          <p className="max-w-xs text-sm text-slate-400">
            Você ainda não possui nenhum processo vinculado. Entre em contato com seu escritório para mais informações.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {processes.map((proc) => {
        const visibleSteps = proc.steps
          .filter((s) => s.visibleToClient)
          .sort((a, b) => a.sortOrder - b.sortOrder);

        return (
          <div key={proc.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {/* Process header */}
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
              <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-400">
                <span>Aberto em {new Date(proc.createdAt).toLocaleDateString("pt-BR")}</span>
                {proc.assignedToName && <span>Responsável: {proc.assignedToName}</span>}
              </div>
            </div>

            {/* Timeline */}
            <div className="px-6 py-5">
              <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Andamento do processo
              </p>

              {visibleSteps.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed border-slate-200 py-8 text-center">
                  <p className="text-sm text-slate-400">Nenhuma atualização disponível no momento</p>
                </div>
              ) : (
                <ol className="relative border-l border-slate-200 pl-6 space-y-5">
                  {visibleSteps.map((step) => (
                    <li key={step.id} className="relative">
                      <span className="absolute -left-[25px] flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-brand ring-1 ring-brand/30" />
                      <div className="rounded-xl bg-slate-50 p-4">
                        <p className="text-sm font-semibold text-slate-800">{step.title}</p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {new Date(step.occurredAt).toLocaleDateString("pt-BR", {
                            day: "2-digit",
                            month: "long",
                            year: "numeric",
                          })}
                        </p>
                        {step.description && (
                          <p className="mt-2 text-sm text-slate-600 whitespace-pre-wrap">{step.description}</p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        );
      })}
    </div>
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

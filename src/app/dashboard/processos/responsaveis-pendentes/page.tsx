import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";

export default async function PendingProcessAssigneesPage() {
  const session = await requireSession();
  const { role, companyId } = session.user;
  if (role !== ROLES.ADMIN && role !== ROLES.MANAGER) {
    redirect("/dashboard/processos");
  }

  const issues = await prisma.processAssigneeMigrationIssue.findMany({
    where: {
      reason: "NO_ELIGIBLE_RESPONSIBLE",
      resolvedAt: null,
      process: { assignees: { none: {} } },
      ...(role === ROLES.ADMIN ? {} : { companyId: companyId ?? "__none__" }),
    },
    orderBy: [{ companyId: "asc" }, { createdAt: "asc" }],
    include: {
      process: {
        select: {
          id: true,
          title: true,
          number: true,
          company: { select: { name: true } },
        },
      },
    },
  });

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">
            Processos sem advogados responsáveis
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
            Nenhum responsável foi escolhido automaticamente. Abra cada processo e atribua um ou mais advogados do escritório.
          </p>
        </div>
        <Link
          href="/dashboard/processos"
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-darkline dark:text-slate-200 dark:hover:bg-darkpanel"
        >
          Voltar aos processos
        </Link>
      </div>

      {issues.length === 0 ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
          Não há processos pendentes de atribuição.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-amber-200 bg-white dark:border-amber-900 dark:bg-darkbg">
          <p className="border-b border-amber-100 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            {issues.length} {issues.length === 1 ? "processo precisa" : "processos precisam"} de correção
          </p>
          <ul className="divide-y divide-slate-100 dark:divide-darkline">
            {issues.map(({ id, process }) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 dark:text-white">{process.title}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                    {process.number ?? "Sem número"} · {process.company.name}
                  </p>
                </div>
                <Link
                  href={`/dashboard/processos/${process.id}`}
                  className="shrink-0 rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white transition hover:bg-brand-600"
                >
                  Atribuir responsáveis
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </main>
  );
}

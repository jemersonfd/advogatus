import { requireSession } from "@/lib/auth-helpers";
import { getDashboardMetrics } from "@/lib/dashboard-metrics";
import { ROLES } from "@/lib/roles";

export default async function DashboardPage() {
  const session = await requireSession();
  const metrics = await getDashboardMetrics(session);

  const roleNote =
    session.user.role === ROLES.ADMIN
      ? "Você vê métricas consolidadas de todos os escritórios."
      : session.user.companyId
        ? "Métricas do seu escritório."
        : "Sua conta ainda não está vinculada a um escritório. Peça ao administrador da plataforma.";

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Visão geral</h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{roleNote}</p>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <MetricCard
          title="Processos ativos"
          value={metrics.activeProcesses}
          hint="Status ativo no sistema"
        />
        <MetricCard
          title="Prazos próximos"
          value={metrics.deadlinesSoon}
          hint="Nos próximos 30 dias"
        />
        <MetricCard title="Novos clientes" value={metrics.newClients} hint="Últimos 30 dias" />
      </div>
    </div>
  );
}

function MetricCard({ title, value, hint }: { title: string; value: number; hint: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <p className="text-sm font-medium text-slate-500 dark:text-zinc-400">{title}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">{value}</p>
      <p className="mt-1 text-xs text-slate-500 dark:text-zinc-500">{hint}</p>
    </div>
  );
}

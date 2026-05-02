import { auth } from "@/auth";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { formatCnj } from "@/lib/datajud";

/**
 * Detalhe somente-leitura de um processo PJe para o cliente. Visibilidade
 * restrita: o processo precisa estar vinculado ao próprio usuário
 * (`clientId`) e à empresa dele (`companyId`) — defesa em profundidade
 * contra IDOR intra-tenant. Mostra a linha do tempo COMPLETA das
 * movimentações (sem ações de sincronização nem mensagens de erro).
 */
export default async function ClientPjeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== ROLES.CLIENT) redirect("/dashboard");

  const { id } = await params;
  const userId = session.user.id;
  const companyId = session.user.companyId ?? "__none__";

  const proc = await prisma.pjeProcess.findFirst({
    where: { id, clientId: userId, companyId },
    include: {
      // Cliente só enxerga movimentações marcadas como visíveis pelo
      // escritório (campo `visibleToClient`, default true). Movimentações
      // ocultadas pelo advogado responsável não aparecem aqui.
      movements: {
        where: { visibleToClient: true },
        orderBy: { dataHora: "desc" },
      },
    },
  });
  if (!proc) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard/cliente/processos-pje"
          className="text-sm font-medium text-slate-500 hover:text-brand"
        >
          ← Meus processos (PJe)
        </Link>
      </div>

      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          {proc.tribunalLabel}
          {proc.grau && ` · ${proc.grau}`}
          {proc.formato && ` · ${proc.formato}`}
        </p>
        <h1 className="mt-1 font-mono text-xl font-semibold text-slate-900 dark:text-white">
          {formatCnj(proc.numeroCnj)}
        </h1>
        {proc.classe && (
          <p className="mt-1 text-sm text-slate-700 dark:text-zinc-300">
            {proc.classe}
          </p>
        )}
        {proc.assuntos && (
          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
            {proc.assuntos}
          </p>
        )}
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <Field label="Órgão julgador" value={proc.orgaoJulgador} />
          <Field label="Sistema" value={proc.sistema} />
          <Field
            label="Ajuizamento"
            value={
              proc.dataAjuizamento
                ? proc.dataAjuizamento.toLocaleDateString("pt-BR")
                : null
            }
          />
          <Field
            label="Última atualização"
            value={
              proc.lastSyncedAt
                ? proc.lastSyncedAt.toLocaleString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                  })
                : "Aguardando primeira sincronização"
            }
          />
        </dl>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <header className="border-b border-slate-100 px-6 py-4 dark:border-zinc-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Linha do tempo
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
            {proc.movements.length}{" "}
            {proc.movements.length === 1 ? "movimentação" : "movimentações"}
            {" — mais recentes primeiro"}
          </p>
        </header>
        {proc.movements.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-slate-500 dark:text-zinc-400">
            Ainda não há movimentações registradas. Assim que o tribunal
            divulgar a próxima atualização, ela aparecerá aqui.
          </p>
        ) : (
          <ol className="divide-y divide-slate-100 dark:divide-zinc-800">
            {proc.movements.map((m) => (
              <li key={m.id} className="flex gap-4 px-6 py-4">
                <div className="w-32 shrink-0 text-xs text-slate-500 dark:text-zinc-400">
                  {m.dataHora.toLocaleString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                  })}
                </div>
                <div className="min-w-0 flex-1 text-sm text-slate-800 dark:text-zinc-200">
                  {m.nome}
                </div>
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

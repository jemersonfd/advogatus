import { auth } from "@/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { formatCnj } from "@/lib/datajud";

/**
 * Hub do cliente: lista de processos do escritório monitorados via DataJud
 * que estão vinculados a este usuário (role=CLIENT). Visão somente leitura
 * — o cliente não pode editar, sincronizar manualmente nem ver erros de
 * sincronização (apenas o conteúdo público vindo do CNJ).
 */
export default async function ClientPjePage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== ROLES.CLIENT) redirect("/dashboard");

  const userId = session.user.id;
  const companyId = session.user.companyId ?? "__none__";

  const processes = await prisma.pjeProcess.findMany({
    where: { clientId: userId, companyId },
    orderBy: { updatedAt: "desc" },
    include: {
      movements: {
        where: { visibleToClient: true },
        orderBy: { dataHora: "desc" },
        take: 5,
      },
    },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard"
          className="text-sm font-medium text-slate-500 hover:text-brand"
        >
          ← Meu painel
        </Link>
      </div>

      <header>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">
          Processos (PJe)
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
          Acompanhamento automático dos seus processos públicos via API do
          CNJ. As informações são atualizadas diariamente pelo escritório.
        </p>
      </header>

      {processes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Você ainda não tem processos monitorados pelo seu escritório.
          </p>
        </div>
      ) : (
        <ul className="space-y-4">
          {processes.map((p) => (
            <li
              key={p.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    {p.tribunalLabel}
                    {p.grau && ` · ${p.grau}`}
                  </p>
                  <Link
                    href={`/dashboard/cliente/processos-pje/${p.id}`}
                    className="mt-0.5 block font-mono text-sm font-semibold text-slate-900 hover:text-brand dark:text-white"
                  >
                    {formatCnj(p.numeroCnj)}
                  </Link>
                  {p.classe && (
                    <p className="mt-1 text-sm text-slate-700 dark:text-zinc-300">
                      {p.classe}
                    </p>
                  )}
                  {p.orgaoJulgador && (
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                      {p.orgaoJulgador}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                    {p.status === "ACTIVE" ? "Em andamento" : p.status}
                  </span>
                  <Link
                    href={`/dashboard/cliente/processos-pje/${p.id}`}
                    className="text-[11px] font-semibold text-brand hover:underline"
                  >
                    Ver linha do tempo →
                  </Link>
                </div>
              </div>

              {p.movements.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-3 dark:border-zinc-800">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Últimas movimentações
                  </p>
                  <ol className="mt-2 space-y-2">
                    {p.movements.map((m) => (
                      <li key={m.id} className="flex gap-3 text-xs">
                        <span className="w-28 shrink-0 text-slate-500 dark:text-zinc-400">
                          {m.dataHora.toLocaleDateString("pt-BR", {
                            timeZone: "America/Sao_Paulo",
                          })}
                        </span>
                        <span className="flex-1 text-slate-700 dark:text-zinc-200">
                          {m.nome}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

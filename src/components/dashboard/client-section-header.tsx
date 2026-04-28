import Link from "next/link";

/**
 * Cabeçalho enxuto usado em cada subtela standalone do cliente
 * (`/dashboard/clientes/[id]/dados|contatos|documentos|contratos`).
 *
 * Mostra um link "← Voltar para {nome do cliente}" apontando para o hub do
 * cliente e o título da seção atual. Não renderiza avatar, status, dados
 * primários nem a grade de cards de navegação — para isso o usuário volta ao
 * hub.
 */
export function ClientSectionHeader({
  clientId,
  clientName,
  title,
}: {
  clientId: string;
  clientName: string;
  title: string;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <Link
        href={`/dashboard/clientes/${clientId}`}
        className="inline-flex w-fit items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
      >
        <svg
          className="h-4 w-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M19 12H5M12 5l-7 7 7 7" />
        </svg>
        Voltar para {clientName}
      </Link>
      <h1 className="text-xl font-semibold text-slate-900 dark:text-white">{title}</h1>
    </div>
  );
}

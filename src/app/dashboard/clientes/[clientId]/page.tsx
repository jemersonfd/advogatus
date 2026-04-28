/**
 * Página índice (hub) dos detalhes do cliente.
 * O conteúdo de cada seção (dados, contatos, documentos, contratos) vive em
 * subrotas separadas. Esta página apenas exibe um placeholder pedindo para
 * o usuário escolher uma seção nos cards acima.
 */
export default function ClientDetailIndexPage() {
  return (
    <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-500">
      Selecione uma seção acima para ver mais detalhes do cliente.
    </div>
  );
}

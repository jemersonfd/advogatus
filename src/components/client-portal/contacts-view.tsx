type ContactItem = {
  id: string;
  name: string;
  phone: string;
  relationship: string | null;
  role: string;
};

/**
 * Lista de contatos em modo somente-leitura para o portal do cliente.
 * Espelha o visual de `ContactsCrud` mas remove botões de criar/editar/excluir
 * e a busca (a quantidade típica é pequena).
 */
export function ContactsView({ contacts }: { contacts: ContactItem[] }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="border-b border-slate-100 px-6 py-5 dark:border-zinc-800">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Contatos</h2>
        <p className="mt-0.5 text-sm text-slate-400 dark:text-zinc-500">
          {contacts.length} {contacts.length === 1 ? "contato cadastrado" : "contatos cadastrados"}
        </p>
      </div>

      {contacts.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16 text-center">
          <EmptyIcon />
          <p className="text-sm font-medium text-slate-500 dark:text-zinc-400">
            Nenhum contato cadastrado
          </p>
          <p className="text-xs text-slate-400 dark:text-zinc-500">
            Os contatos cadastrados pelo escritório aparecerão aqui.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-zinc-800">
          {contacts.map((c) => {
            const initials = c.name
              .split(" ")
              .slice(0, 2)
              .map((w) => w[0])
              .join("")
              .toUpperCase();
            return (
              <div
                key={c.id}
                className="flex items-center gap-3 px-5 py-4 transition-colors hover:bg-slate-50/70 dark:hover:bg-zinc-800/50"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  {initials || "?"}
                </div>
                <div className="grid min-w-0 flex-1 grid-cols-1 gap-x-6 gap-y-0.5 sm:grid-cols-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-zinc-100">
                      {c.name}
                    </p>
                    {c.relationship && (
                      <p className="truncate text-xs text-slate-400 dark:text-zinc-500">
                        {c.relationship}
                      </p>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs text-slate-500 dark:text-zinc-400">{c.phone}</p>
                  </div>
                  <div className="min-w-0">
                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {c.role}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function EmptyIcon() {
  return (
    <svg
      className="h-10 w-10 text-slate-200 dark:text-zinc-700"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

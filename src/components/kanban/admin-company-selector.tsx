"use client";

import { useRouter } from "next/navigation";

type Company = { id: string; name: string };

export function AdminCompanySelector({
  companies,
  activeId,
}: {
  companies: Company[];
  activeId: string;
}) {
  const router = useRouter();

  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-400">
        Escritório
      </span>
      <select
        value={activeId}
        onChange={(e) => router.push(`/dashboard/tarefas?company=${e.target.value}`)}
        className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-900 outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/10"
      >
        {companies.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
}

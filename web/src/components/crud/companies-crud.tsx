"use client";

import { createCompany, deleteCompanyByForm, updateCompany } from "@/app/actions/companies";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { cities, states } from "estados-cidades";
import { useMemo, useState } from "react";

type Company = {
  id: string;
  name: string;
  cnpj: string;
  state: string;
  city: string;
};

export function CompaniesCrud({ companies }: { companies: Company[] }) {
  const [openCreate, setOpenCreate] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [deleting, setDeleting] = useState<Company | null>(null);

  return (
    <section className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-zinc-800">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Listagem de escritórios</h2>
        <button
          type="button"
          onClick={() => setOpenCreate(true)}
          className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white dark:bg-white dark:text-zinc-900"
        >
          Adicionar novo
        </button>
      </div>

      <table className="min-w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 dark:border-zinc-800 dark:bg-zinc-800/50">
          <tr>
            <th className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">Nome</th>
            <th className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">CNPJ</th>
            <th className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">Local</th>
            <th className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300 text-right">Ações</th>
          </tr>
        </thead>
        <tbody>
          {companies.length === 0 && (
            <tr>
              <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                Nenhum escritório cadastrado.
              </td>
            </tr>
          )}
          {companies.map((c) => (
            <tr key={c.id} className="border-b border-slate-100 dark:border-zinc-800">
              <td className="px-4 py-3 text-slate-900 dark:text-white">{c.name}</td>
              <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{formatCnpj(c.cnpj)}</td>
              <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                {c.city} / {c.state}
              </td>
              <td className="px-4 py-3">
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(c)}
                    className="rounded-md p-2 text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    title="Editar"
                  >
                    <EditIcon />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(c)}
                    className="rounded-md p-2 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                    title="Excluir"
                  >
                    <TrashIcon />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <AppModal open={openCreate} onClose={() => setOpenCreate(false)} title="Adicionar escritório">
        <CompanyForm
          submitLabel="Criar"
          onSubmitted={() => setOpenCreate(false)}
          action={createCompany}
        />
      </AppModal>

      <AppModal open={!!editing} onClose={() => setEditing(null)} title="Editar escritório">
        {editing && (
          <CompanyForm
            submitLabel="Salvar alterações"
            initial={editing}
            onSubmitted={() => setEditing(null)}
            action={updateCompany}
          />
        )}
      </AppModal>

      <ConfirmDeleteModal
        open={!!deleting}
        description={
          deleting
            ? `Deseja realmente excluir o escritório "${deleting.name}"? Esta ação não poderá ser desfeita.`
            : ""
        }
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          const fd = new FormData();
          fd.set("id", deleting.id);
          void deleteCompanyByForm(fd);
          setDeleting(null);
        }}
      />
    </section>
  );
}

function CompanyForm({
  action,
  submitLabel,
  initial,
  onSubmitted,
}: {
  action: (formData: FormData) => Promise<void>;
  submitLabel: string;
  initial?: Company;
  onSubmitted: () => void;
}) {
  const [stateValue, setStateValue] = useState<string>(initial?.state ?? "");
  const [cnpjValue, setCnpjValue] = useState<string>(formatCnpj(initial?.cnpj ?? ""));
  const cityOptions = useMemo(() => {
    if (!stateValue) return [];
    return cities(stateValue);
  }, [stateValue]);

  return (
    <form
      action={async (formData) => {
        await action(formData);
        onSubmitted();
      }}
      className="grid gap-4 sm:grid-cols-2"
    >
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="sm:col-span-2">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Nome</label>
        <input
          name="name"
          defaultValue={initial?.name}
          required
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">CNPJ</label>
        <input
          name="cnpj"
          value={cnpjValue}
          onChange={(e) => setCnpjValue(maskCnpj(e.target.value))}
          inputMode="numeric"
          placeholder="00.000.000/0000-00"
          maxLength={18}
          required
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Estado</label>
        <select
          name="state"
          defaultValue={initial?.state ?? ""}
          onChange={(e) => setStateValue(e.target.value)}
          required
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
        >
          <option value="">Selecione...</option>
          {states().map((uf) => (
            <option key={uf} value={uf}>
              {STATE_NAMES[uf] ?? uf}
            </option>
          ))}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Cidade</label>
        <select
          name="city"
          defaultValue={initial?.city}
          required
          disabled={!stateValue}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
        >
          <option value="">
            {stateValue ? "Selecione..." : "Selecione um estado primeiro"}
          </option>
          {cityOptions.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
      </div>
      <div className="sm:col-span-2 flex justify-end">
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-zinc-900"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

const STATE_NAMES: Record<string, string> = {
  AC: "Acre",
  AL: "Alagoas",
  AP: "Amapa",
  AM: "Amazonas",
  BA: "Bahia",
  CE: "Ceara",
  DF: "Distrito Federal",
  ES: "Espirito Santo",
  GO: "Goias",
  MA: "Maranhao",
  MT: "Mato Grosso",
  MS: "Mato Grosso do Sul",
  MG: "Minas Gerais",
  PA: "Para",
  PB: "Paraiba",
  PR: "Parana",
  PE: "Pernambuco",
  PI: "Piaui",
  RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte",
  RS: "Rio Grande do Sul",
  RO: "Rondonia",
  RR: "Roraima",
  SC: "Santa Catarina",
  SP: "Sao Paulo",
  SE: "Sergipe",
  TO: "Tocantins",
};

function formatCnpj(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 14) return value;
  return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
}

function maskCnpj(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 14);
  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  if (digits.length <= 8) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5)}`;
  if (digits.length <= 12) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

function EditIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}

"use client";

import { createClient, deleteClient, updateClient } from "@/app/actions/clients";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { useState } from "react";

type Company = { id: string; name: string };
type ClientItem = {
  id: string;
  name: string;
  username: string;
  email: string | null;
  companyId: string | null;
  companyName: string | null;
};

export function ClientsCrud({
  clients,
  companies,
  canSelectCompany,
}: {
  clients: ClientItem[];
  companies: Company[];
  canSelectCompany: boolean;
}) {
  const [openCreate, setOpenCreate] = useState(false);
  const [editing, setEditing] = useState<ClientItem | null>(null);
  const [deleting, setDeleting] = useState<ClientItem | null>(null);

  return (
    <section className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-zinc-800">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Listagem de clientes</h2>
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
            <th className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">Username</th>
            <th className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">E-mail</th>
            <th className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">Escritório</th>
            <th className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300 text-right">Ações</th>
          </tr>
        </thead>
        <tbody>
          {clients.length === 0 && (
            <tr>
              <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                Nenhum cliente cadastrado.
              </td>
            </tr>
          )}
          {clients.map((c) => (
            <tr key={c.id} className="border-b border-slate-100 dark:border-zinc-800">
              <td className="px-4 py-3 text-slate-900 dark:text-white">{c.name}</td>
              <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{c.username}</td>
              <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{c.email ?? "—"}</td>
              <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{c.companyName ?? "—"}</td>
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

      <AppModal open={openCreate} onClose={() => setOpenCreate(false)} title="Adicionar cliente">
        <ClientCreateForm
          companies={companies}
          canSelectCompany={canSelectCompany}
          onSubmitted={() => setOpenCreate(false)}
        />
      </AppModal>

      <AppModal open={!!editing} onClose={() => setEditing(null)} title="Editar cliente">
        {editing && (
          <ClientEditForm
            client={editing}
            companies={companies}
            canSelectCompany={canSelectCompany}
            onSubmitted={() => setEditing(null)}
          />
        )}
      </AppModal>

      <ConfirmDeleteModal
        open={!!deleting}
        description={
          deleting
            ? `Deseja realmente excluir o cliente "${deleting.name}"? Esta ação não poderá ser desfeita.`
            : ""
        }
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          const fd = new FormData();
          fd.set("id", deleting.id);
          void deleteClient(fd);
          setDeleting(null);
        }}
      />
    </section>
  );
}

function ClientCreateForm({
  companies,
  canSelectCompany,
  onSubmitted,
}: {
  companies: Company[];
  canSelectCompany: boolean;
  onSubmitted: () => void;
}) {
  const defaultCompanyId = !canSelectCompany && companies.length === 1 ? companies[0].id : "";
  return (
    <form
      action={async (formData) => {
        await createClient(formData);
        onSubmitted();
      }}
      className="grid gap-4 sm:grid-cols-2"
    >
      <Field label="Nome" name="name" required />
      <Field label="Username" name="username" required minLength={3} />
      <Field label="E-mail (opcional)" name="email" type="email" />
      <Field label="Senha inicial" name="password" type="password" minLength={6} required />
      {canSelectCompany ? (
        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Escritório</label>
          <select
            name="companyId"
            required
            defaultValue={defaultCompanyId}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
          >
            <option value="">Selecione...</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <input type="hidden" name="companyId" value={defaultCompanyId} />
      )}
      <div className="sm:col-span-2 flex justify-end">
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-zinc-900"
        >
          Criar cliente
        </button>
      </div>
    </form>
  );
}

function ClientEditForm({
  client,
  companies,
  canSelectCompany,
  onSubmitted,
}: {
  client: ClientItem;
  companies: Company[];
  canSelectCompany: boolean;
  onSubmitted: () => void;
}) {
  return (
    <form
      action={async (formData) => {
        await updateClient(formData);
        onSubmitted();
      }}
      className="grid gap-4 sm:grid-cols-2"
    >
      <input type="hidden" name="id" value={client.id} />
      <Field label="Nome" name="name" required defaultValue={client.name} />
      <Field label="Username" name="username" required minLength={3} defaultValue={client.username} />
      <Field label="E-mail (opcional)" name="email" type="email" defaultValue={client.email ?? ""} />
      {canSelectCompany ? (
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Escritório</label>
          <select
            name="companyId"
            required
            defaultValue={client.companyId ?? ""}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
          >
            <option value="">Selecione...</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <input type="hidden" name="companyId" value={client.companyId ?? ""} />
      )}
      <div className="sm:col-span-2 flex justify-end">
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-zinc-900"
        >
          Salvar alterações
        </button>
      </div>
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  minLength,
  defaultValue,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  minLength?: number;
  defaultValue?: string;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</label>
      <input
        name={name}
        type={type}
        required={required}
        minLength={minLength}
        defaultValue={defaultValue}
        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
      />
    </div>
  );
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

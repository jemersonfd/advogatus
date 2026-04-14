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
  phone: string | null;
  address: string | null;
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
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Clientes</h2>
          <p className="mt-0.5 text-sm text-slate-400">
            {clients.length} {clients.length === 1 ? "cliente cadastrado" : "clientes cadastrados"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenCreate(true)}
          className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
        >
          <PlusIcon />
          <span className="hidden sm:inline">Novo cliente</span>
          <span className="sm:hidden">Novo</span>
        </button>
      </div>

      {/* ── Mobile card list ── */}
      <div className="md:hidden">
        {clients.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <UserEmptyIcon />
            <p className="text-sm font-medium text-slate-500">Nenhum cliente cadastrado</p>
            <p className="text-xs text-slate-400">Toque em &ldquo;Novo&rdquo; para adicionar</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {clients.map((c) => {
              const initials = c.name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
              return (
                <div key={c.id} className="flex items-center gap-3 px-4 py-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand">
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900">{c.name}</p>
                    <p className="truncate text-xs text-slate-500">
                      @{c.username}{c.email ? ` · ${c.email}` : ""}
                    </p>
                    {c.phone && <p className="truncate text-xs text-slate-400">{c.phone}</p>}
                    {c.companyName && (
                      <p className="truncate text-xs text-slate-400">{c.companyName}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={() => setEditing(c)}
                      className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-brand-50 hover:text-brand"
                      title="Editar"
                    >
                      <EditIcon />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(c)}
                      className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500"
                      title="Excluir"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Desktop table ── */}
      <div className="hidden overflow-x-auto md:block">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100">
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Nome</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Username</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">E-mail</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Telefone</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Escritório</th>
              <th className="px-6 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-400">Ações</th>
            </tr>
          </thead>
          <tbody>
            {clients.length === 0 && (
              <tr>
                <td colSpan={6}>
                  <div className="flex flex-col items-center gap-2 py-16 text-center">
                    <UserEmptyIcon />
                    <p className="text-sm font-medium text-slate-500">Nenhum cliente cadastrado</p>
                    <p className="text-xs text-slate-400">Clique em &ldquo;Novo cliente&rdquo; para adicionar</p>
                  </div>
                </td>
              </tr>
            )}
            {clients.map((c) => {
              const initials = c.name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
              return (
                <tr key={c.id} className="group border-b border-slate-50 transition-colors last:border-0 hover:bg-slate-50/70">
                  <td className="px-6 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900">{c.name}</p>
                        {c.address && <p className="truncate text-xs text-slate-400">{c.address}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-3.5 text-slate-500">{c.username}</td>
                  <td className="px-6 py-3.5 text-slate-500">{c.email ?? <span className="text-slate-300">—</span>}</td>
                  <td className="px-6 py-3.5 text-slate-500">{c.phone ?? <span className="text-slate-300">—</span>}</td>
                  <td className="px-6 py-3.5 text-slate-500">{c.companyName ?? <span className="text-slate-300">—</span>}</td>
                  <td className="px-6 py-3.5">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => setEditing(c)}
                        className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-brand-50 hover:text-brand"
                        title="Editar"
                      >
                        <EditIcon />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(c)}
                        className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500"
                        title="Excluir"
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <AppModal open={openCreate} onClose={() => setOpenCreate(false)} title="Novo cliente">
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
        description={deleting ? `Deseja realmente excluir o cliente "${deleting.name}"? Esta ação não poderá ser desfeita.` : ""}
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

/* ── Create form ── */

function ClientCreateForm({ companies, canSelectCompany, onSubmitted }: { companies: Company[]; canSelectCompany: boolean; onSubmitted: () => void }) {
  const defaultCompanyId = !canSelectCompany && companies.length === 1 ? companies[0].id : "";
  return (
    <form action={async (fd) => { await createClient(fd); onSubmitted(); }} className="grid gap-4 sm:grid-cols-2">
      <Field label="Nome" name="name" required />
      <Field label="Username" name="username" required minLength={3} />
      <Field label="E-mail (opcional)" name="email" type="email" />
      <Field label="Telefone (opcional)" name="phone" type="tel" placeholder="(11) 99999-9999" />
      <div className="sm:col-span-2">
        <label className={labelCls}>Endereço (opcional)</label>
        <input name="address" className={inputCls} placeholder="Rua, número, bairro, cidade" />
      </div>
      <Field label="Senha inicial" name="password" type="password" minLength={6} required />
      {canSelectCompany ? (
        <div>
          <label className={labelCls}>Escritório</label>
          <select name="companyId" required defaultValue={defaultCompanyId} className={inputCls}>
            <option value="">Selecione...</option>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      ) : (
        <input type="hidden" name="companyId" value={defaultCompanyId} />
      )}
      <div className="sm:col-span-2 flex justify-end pt-2">
        <SubmitBtn>Criar cliente</SubmitBtn>
      </div>
    </form>
  );
}

/* ── Edit form ── */

function ClientEditForm({ client, companies, canSelectCompany, onSubmitted }: { client: ClientItem; companies: Company[]; canSelectCompany: boolean; onSubmitted: () => void }) {
  return (
    <form action={async (fd) => { await updateClient(fd); onSubmitted(); }} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={client.id} />

      {/* Basic info */}
      <Field label="Nome" name="name" required defaultValue={client.name} />
      <Field label="Username" name="username" required minLength={3} defaultValue={client.username} />
      <Field label="E-mail (opcional)" name="email" type="email" defaultValue={client.email ?? ""} />
      <Field label="Telefone (opcional)" name="phone" type="tel" placeholder="(11) 99999-9999" defaultValue={client.phone ?? ""} />

      <div className="sm:col-span-2">
        <label className={labelCls}>Endereço (opcional)</label>
        <input name="address" defaultValue={client.address ?? ""} className={inputCls} placeholder="Rua, número, bairro, cidade" />
      </div>

      {/* Company */}
      {canSelectCompany ? (
        <div>
          <label className={labelCls}>Escritório</label>
          <select name="companyId" required defaultValue={client.companyId ?? ""} className={inputCls}>
            <option value="">Selecione...</option>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      ) : (
        <input type="hidden" name="companyId" value={client.companyId ?? ""} />
      )}

      {/* Password change */}
      <div className="sm:col-span-2">
        <div className="flex items-center gap-2 mb-3">
          <div className="flex-1 h-px bg-slate-100" />
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Alterar senha</span>
          <div className="flex-1 h-px bg-slate-100" />
        </div>
        <label className={labelCls}>Nova senha (deixe em branco para manter a atual)</label>
        <input
          name="newPassword"
          type="password"
          minLength={6}
          className={inputCls}
          placeholder="Mínimo 6 caracteres"
          autoComplete="new-password"
        />
      </div>

      <div className="sm:col-span-2 flex justify-end pt-2">
        <SubmitBtn>Salvar alterações</SubmitBtn>
      </div>
    </form>
  );
}

/* ── Shared UI ── */

const inputCls = "mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/10";
const labelCls = "block text-xs font-semibold uppercase tracking-wide text-slate-500";

function Field({ label, name, type = "text", required, minLength, defaultValue, placeholder }: { label: string; name: string; type?: string; required?: boolean; minLength?: number; defaultValue?: string; placeholder?: string }) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      <input name={name} type={type} required={required} minLength={minLength} defaultValue={defaultValue} placeholder={placeholder} className={inputCls} />
    </div>
  );
}

function SubmitBtn({ children }: { children: React.ReactNode }) {
  return (
    <button type="submit" className="flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600">
      {children}
    </button>
  );
}

function PlusIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>;
}

function EditIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" /></svg>;
}

function TrashIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" /></svg>;
}

function UserEmptyIcon() {
  return <svg className="h-10 w-10 text-slate-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 7.5a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0115 0" /></svg>;
}

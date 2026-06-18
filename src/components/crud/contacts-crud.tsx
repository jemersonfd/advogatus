"use client";

import { createContact, createClientContact, deleteContact, updateContact } from "@/app/actions/contacts";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { useMemo, useState } from "react";

function maskPhone(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

type Company = { id: string; name: string };
type ContactItem = {
  id: string;
  name: string;
  phone: string;
  relationship: string | null;
  role: string;
  companyId: string;
  companyName: string | null;
};

export function ContactsCrud({
  contacts,
  companies,
  canSelectCompany,
  clientId,
}: {
  contacts: ContactItem[];
  companies: Company[];
  canSelectCompany: boolean;
  clientId?: string;
}) {
  const [openCreate, setOpenCreate] = useState(false);
  const [editing, setEditing] = useState<ContactItem | null>(null);
  const [deleting, setDeleting] = useState<ContactItem | null>(null);
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q) ||
        (c.relationship ?? "").toLowerCase().includes(q)
    );
  }, [contacts, search]);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-darkline dark:bg-darkpanel">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 dark:border-darkline">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Contatos</h2>
          <p className="mt-0.5 text-sm text-slate-400 dark:text-zinc-500">
            {contacts.length} {contacts.length === 1 ? "contato cadastrado" : "contatos cadastrados"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenCreate(true)}
          className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
        >
          <PlusIcon />
          <span className="hidden sm:inline">Novo contato</span>
          <span className="sm:hidden">Novo</span>
        </button>
      </div>

      {/* Search */}
      <div className="border-b border-slate-100 px-5 py-3 dark:border-darkline">
        <div className="relative">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, função ou parentesco…"
            className={inputCls}
          />
        </div>
      </div>

      {/* List */}
      <div>
        {contacts.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <ContactEmptyIcon />
            <p className="text-sm font-medium text-slate-500 dark:text-zinc-400">Nenhum contato cadastrado</p>
            <p className="text-xs text-slate-400 dark:text-zinc-500">Clique em &ldquo;Novo contato&rdquo; para adicionar</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <ContactEmptyIcon />
            <p className="text-sm font-medium text-slate-500 dark:text-zinc-400">Nenhum contato encontrado</p>
            <p className="text-xs text-slate-400 dark:text-zinc-500">Tente outro termo de busca</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-darkline">
            {filtered.map((c) => {
              const initials = c.name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
              return (
                <div key={c.id} className="flex items-center gap-3 px-5 py-4 transition-colors hover:bg-slate-50/70 dark:hover:bg-darkbg/60">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1 grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-0.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-zinc-100">{c.name}</p>
                      {c.relationship && (
                        <p className="truncate text-xs text-slate-400 dark:text-zinc-500">{c.relationship}</p>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs text-slate-500 dark:text-zinc-400">{c.phone}</p>
                    </div>
                    <div className="min-w-0">
                      <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {c.role}
                      </span>
                      {canSelectCompany && !clientId && c.companyName && (
                        <p className="mt-0.5 truncate text-xs text-slate-400 dark:text-zinc-500">{c.companyName}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={() => setEditing(c)}
                      className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-brand-50 hover:text-brand dark:text-zinc-500 dark:hover:bg-brand-500/10 dark:hover:text-brand-300"
                      title="Editar"
                    >
                      <EditIcon />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(c)}
                      className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500 dark:text-zinc-500 dark:hover:bg-red-900/20 dark:hover:text-red-400"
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

      <AppModal open={openCreate} onClose={() => setOpenCreate(false)} title="Novo contato">
        <ContactForm
          companies={companies}
          canSelectCompany={canSelectCompany}
          clientId={clientId}
          onSubmitted={() => setOpenCreate(false)}
        />
      </AppModal>

      <AppModal open={!!editing} onClose={() => setEditing(null)} title="Editar contato">
        {editing && (
          <ContactForm
            contact={editing}
            companies={companies}
            canSelectCompany={canSelectCompany}
            clientId={clientId}
            onSubmitted={() => setEditing(null)}
          />
        )}
      </AppModal>

      <ConfirmDeleteModal
        open={!!deleting}
        description={
          deleting
            ? `Deseja realmente excluir o contato "${deleting.name}"? Esta ação não poderá ser desfeita.`
            : ""
        }
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          const fd = new FormData();
          fd.set("id", deleting.id);
          void deleteContact(fd);
          setDeleting(null);
        }}
      />
    </section>
  );
}

/* ── Form ── */

function ContactForm({
  contact,
  companies,
  canSelectCompany,
  clientId,
  onSubmitted,
}: {
  contact?: ContactItem;
  companies: Company[];
  canSelectCompany: boolean;
  clientId?: string;
  onSubmitted: () => void;
}) {
  const [phone, setPhone] = useState(() => maskPhone(contact?.phone ?? ""));

  const defaultCompanyId =
    !canSelectCompany && companies.length === 1 ? companies[0].id : (contact?.companyId ?? "");

  const action = contact
    ? async (fd: FormData) => { await updateContact(fd); onSubmitted(); }
    : clientId
    ? async (fd: FormData) => { await createClientContact(fd); onSubmitted(); }
    : async (fd: FormData) => { await createContact(fd); onSubmitted(); };

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {contact && <input type="hidden" name="id" value={contact.id} />}
      {clientId && !contact && <input type="hidden" name="clientId" value={clientId} />}
      {!canSelectCompany && !clientId && <input type="hidden" name="companyId" value={defaultCompanyId} />}

      <div className="sm:col-span-2">
        <label className={labelCls}>Nome *</label>
        <input name="name" required defaultValue={contact?.name ?? ""} className={inputCls} placeholder="Nome completo" />
      </div>

      <div>
        <label className={labelCls}>Telefone *</label>
        <input
          name="phone"
          required
          type="tel"
          value={phone}
          onChange={(e) => setPhone(maskPhone(e.target.value))}
          className={inputCls}
          placeholder="(11) 99999-9999"
          inputMode="numeric"
        />
      </div>

      <div>
        <label className={labelCls}>Função *</label>
        <input name="role" required defaultValue={contact?.role ?? ""} className={inputCls} placeholder="ex: Testemunha, Perito, Sócio..." />
      </div>

      <div>
        <label className={labelCls}>Parentesco (opcional)</label>
        <input name="relationship" defaultValue={contact?.relationship ?? ""} className={inputCls} placeholder="ex: Cônjuge, Filho, Irmão..." />
      </div>

      {canSelectCompany && !clientId && (
        <div>
          <label className={labelCls}>Escritório *</label>
          <select name="companyId" required defaultValue={defaultCompanyId} className={inputCls}>
            <option value="">Selecione...</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
      )}

      <div className="sm:col-span-2 flex justify-end pt-2">
        <SubmitBtn>{contact ? "Salvar alterações" : "Criar contato"}</SubmitBtn>
      </div>
    </form>
  );
}

/* ── Shared UI ── */

const inputCls = "mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/10 dark:border-darkline dark:bg-darkbg dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:focus:bg-darkpanel";
const labelCls = "block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400";

function SubmitBtn({ children }: { children: React.ReactNode }) {
  return (
    <button type="submit" className="flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600">
      {children}
    </button>
  );
}

/* ── Icons ── */

function PlusIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>;
}
function EditIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" /></svg>;
}
function TrashIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" /></svg>;
}
function ContactEmptyIcon() {
  return <svg className="h-10 w-10 text-slate-200 dark:text-zinc-700" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z" /></svg>;
}
function SearchIcon({ className }: { className?: string }) {
  return <svg className={`h-4 w-4 ${className ?? ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>;
}

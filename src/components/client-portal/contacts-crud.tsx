"use client";

import {
  createClientContactSelf,
  updateClientContactSelf,
  deleteClientContactSelf,
} from "@/app/actions/contacts";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { useState } from "react";

function maskPhone(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

type ContactItem = {
  id: string;
  name: string;
  phone: string;
  relationship: string | null;
  role: string;
};

/**
 * CRUD de contatos para o portal do cliente. O cliente cria, edita e exclui
 * apenas seus próprios contatos — clientId/companyId vêm da sessão no servidor.
 */
export function ContactsCrud({ contacts }: { contacts: ContactItem[] }) {
  const [openCreate, setOpenCreate] = useState(false);
  const [editing, setEditing] = useState<ContactItem | null>(null);
  const [deleting, setDeleting] = useState<ContactItem | null>(null);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 dark:border-zinc-800">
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

      {contacts.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16 text-center">
          <EmptyIcon />
          <p className="text-sm font-medium text-slate-500 dark:text-zinc-400">
            Nenhum contato cadastrado
          </p>
          <p className="text-xs text-slate-400 dark:text-zinc-500">
            Clique em &ldquo;Novo contato&rdquo; para adicionar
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
                    <p className="truncate text-xs text-slate-500 dark:text-zinc-400">{maskPhone(c.phone)}</p>
                  </div>
                  <div className="min-w-0">
                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {c.role}
                    </span>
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

      <AppModal open={openCreate} onClose={() => setOpenCreate(false)} title="Novo contato">
        <ContactForm onSubmitted={() => setOpenCreate(false)} />
      </AppModal>

      <AppModal open={!!editing} onClose={() => setEditing(null)} title="Editar contato">
        {editing && <ContactForm contact={editing} onSubmitted={() => setEditing(null)} />}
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
          void deleteClientContactSelf(fd);
          setDeleting(null);
        }}
      />
    </section>
  );
}

/* ── Form ── */

function ContactForm({
  contact,
  onSubmitted,
}: {
  contact?: ContactItem;
  onSubmitted: () => void;
}) {
  const [phone, setPhone] = useState(() => maskPhone(contact?.phone ?? ""));

  const action = contact
    ? async (fd: FormData) => {
        await updateClientContactSelf(fd);
        onSubmitted();
      }
    : async (fd: FormData) => {
        await createClientContactSelf(fd);
        onSubmitted();
      };

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {contact && <input type="hidden" name="id" value={contact.id} />}

      <div className="sm:col-span-2">
        <label className={labelCls}>Nome *</label>
        <input
          name="name"
          required
          defaultValue={contact?.name ?? ""}
          className={inputCls}
          placeholder="Nome completo"
        />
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
        <input
          name="role"
          required
          defaultValue={contact?.role ?? ""}
          className={inputCls}
          placeholder="ex: Testemunha, Perito, Sócio..."
        />
      </div>

      <div className="sm:col-span-2">
        <label className={labelCls}>Parentesco (opcional)</label>
        <input
          name="relationship"
          defaultValue={contact?.relationship ?? ""}
          className={inputCls}
          placeholder="ex: Cônjuge, Filho, Irmão..."
        />
      </div>

      <div className="flex justify-end pt-2 sm:col-span-2">
        <SubmitBtn>{contact ? "Salvar alterações" : "Criar contato"}</SubmitBtn>
      </div>
    </form>
  );
}

/* ── Shared UI ── */

const inputCls =
  "mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/10 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:focus:bg-zinc-900";
const labelCls =
  "block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400";

function SubmitBtn({ children }: { children: React.ReactNode }) {
  return (
    <button
      type="submit"
      className="flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
    >
      {children}
    </button>
  );
}

/* ── Icons ── */

function PlusIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
function EditIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" />
    </svg>
  );
}
function TrashIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
    </svg>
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

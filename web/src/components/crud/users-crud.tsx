"use client";

import { createUserByAdmin, deleteUserByAdmin, updateUserByAdmin } from "@/app/actions/users";
import {
  AGENDA_USER_COLOR_KEYS,
  AGENDA_USER_COLOR_LABELS,
  AGENDA_USER_COLOR_SWATCH,
  type AgendaUserColorKey,
  isAgendaUserColorKey,
} from "@/lib/agenda-user-colors";
import { ROLES } from "@/lib/roles";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { useState } from "react";

type Company = { id: string; name: string };
type UserItem = {
  id: string; name: string; username: string; email: string | null;
  oab: string | null; role: string; companyId: string | null;
  companyName: string | null; agendaColor: string | null;
};

const ROLE_LABELS: Record<string, string> = {
  [ROLES.ADMIN]: "Admin",
  [ROLES.MANAGER]: "Sócio / Gestor",
  [ROLES.USER]: "Advogado",
  [ROLES.CLIENT]: "Cliente",
};

const ROLE_COLORS: Record<string, string> = {
  [ROLES.ADMIN]: "bg-red-50 text-red-600",
  [ROLES.MANAGER]: "bg-purple-50 text-purple-600",
  [ROLES.USER]: "bg-brand-50 text-brand",
  [ROLES.CLIENT]: "bg-slate-100 text-slate-600",
};

export function UsersCrud({ users, companies, canSelectCompany }: { users: UserItem[]; companies: Company[]; canSelectCompany: boolean }) {
  const [openCreate, setOpenCreate] = useState(false);
  const [editing, setEditing] = useState<UserItem | null>(null);
  const [deleting, setDeleting] = useState<UserItem | null>(null);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Usuários</h2>
          <p className="mt-0.5 text-sm text-slate-400">
            {users.length} {users.length === 1 ? "usuário cadastrado" : "usuários cadastrados"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenCreate(true)}
          className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
        >
          <PlusIcon />
          <span className="hidden sm:inline">Novo usuário</span>
          <span className="sm:hidden">Novo</span>
        </button>
      </div>

      {/* ── Mobile card list ── */}
      <div className="md:hidden">
        {users.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <UserEmptyIcon />
            <p className="text-sm font-medium text-slate-500">Nenhum usuário cadastrado</p>
            <p className="text-xs text-slate-400">Toque em "Novo" para adicionar</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {users.map((u) => {
              const initials = u.name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
              return (
                <div key={u.id} className="flex items-start gap-3 px-4 py-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand">
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate font-semibold text-slate-900">{u.name}</p>
                      <span className={`ml-1 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${ROLE_COLORS[u.role] ?? "bg-slate-100 text-slate-600"}`}>
                        {ROLE_LABELS[u.role] ?? u.role}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {u.email ?? <span className="text-slate-300">Sem e-mail</span>}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      @{u.username}{u.oab ? ` · OAB: ${u.oab}` : ""}
                    </p>
                    {u.companyName && (
                      <p className="truncate text-xs text-slate-400">{u.companyName}</p>
                    )}
                    {u.agendaColor && isAgendaUserColorKey(u.agendaColor) && (
                      <div className="mt-1 flex items-center gap-1.5">
                        <span
                          className={`inline-block h-3 w-3 rounded-full ring-1 ring-slate-200 ring-offset-1 ${AGENDA_USER_COLOR_SWATCH[u.agendaColor]}`}
                        />
                        <span className="text-[10px] text-slate-400">{AGENDA_USER_COLOR_LABELS[u.agendaColor]}</span>
                      </div>
                    )}
                  </div>
                  {u.role !== ROLES.ADMIN && (
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => setEditing(u)}
                        className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-brand-50 hover:text-brand"
                        title="Editar"
                      >
                        <EditIcon />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(u)}
                        className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500"
                        title="Excluir"
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  )}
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
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">OAB</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Papel</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Agenda</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Escritório</th>
              <th className="px-6 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-400">Ações</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 && (
              <tr>
                <td colSpan={8}>
                  <div className="flex flex-col items-center gap-2 py-16 text-center">
                    <UserEmptyIcon />
                    <p className="text-sm font-medium text-slate-500">Nenhum usuário cadastrado</p>
                    <p className="text-xs text-slate-400">Clique em "Novo usuário" para adicionar</p>
                  </div>
                </td>
              </tr>
            )}
            {users.map((u) => {
              const initials = u.name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
              return (
                <tr key={u.id} className="group border-b border-slate-50 transition-colors last:border-0 hover:bg-slate-50/70">
                  <td className="px-6 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand">
                        {initials}
                      </div>
                      <span className="font-medium text-slate-900">{u.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-3.5 text-slate-500">{u.username}</td>
                  <td className="px-6 py-3.5 text-slate-500">{u.email ?? <span className="text-slate-300">—</span>}</td>
                  <td className="px-6 py-3.5 text-slate-500">{u.oab ?? <span className="text-slate-300">—</span>}</td>
                  <td className="px-6 py-3.5">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ROLE_COLORS[u.role] ?? "bg-slate-100 text-slate-600"}`}>
                      {ROLE_LABELS[u.role] ?? u.role}
                    </span>
                  </td>
                  <td className="px-6 py-3.5">
                    {u.agendaColor && isAgendaUserColorKey(u.agendaColor) ? (
                      <span
                        className={`inline-block h-3.5 w-3.5 rounded-full ring-2 ring-slate-200 ring-offset-2 ${AGENDA_USER_COLOR_SWATCH[u.agendaColor]}`}
                        title={AGENDA_USER_COLOR_LABELS[u.agendaColor]}
                      />
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="px-6 py-3.5 text-slate-500">{u.companyName ?? <span className="text-slate-300">—</span>}</td>
                  <td className="px-6 py-3.5">
                    <div className="flex justify-end gap-1">
                      {u.role !== ROLES.ADMIN && (
                        <>
                          <button type="button" onClick={() => setEditing(u)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-brand-50 hover:text-brand" title="Editar">
                            <EditIcon />
                          </button>
                          <button type="button" onClick={() => setDeleting(u)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500" title="Excluir">
                            <TrashIcon />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <AppModal open={openCreate} onClose={() => setOpenCreate(false)} title="Novo usuário">
        <UserCreateForm companies={companies} canSelectCompany={canSelectCompany} onSubmitted={() => setOpenCreate(false)} />
      </AppModal>

      <AppModal open={!!editing} onClose={() => setEditing(null)} title="Editar usuário">
        {editing && <UserEditForm user={editing} companies={companies} canSelectCompany={canSelectCompany} onSubmitted={() => setEditing(null)} />}
      </AppModal>

      <ConfirmDeleteModal
        open={!!deleting}
        description={deleting ? `Deseja realmente excluir "${deleting.name}"? Esta ação não poderá ser desfeita.` : ""}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          const fd = new FormData(); fd.set("id", deleting.id);
          void deleteUserByAdmin(fd); setDeleting(null);
        }}
      />
    </section>
  );
}

function UserCreateForm({ companies, canSelectCompany, onSubmitted }: { companies: Company[]; canSelectCompany: boolean; onSubmitted: () => void }) {
  const defaultCompanyId = !canSelectCompany && companies.length === 1 ? companies[0].id : "";
  const [role, setRole] = useState<string>(ROLES.MANAGER);
  const isClient = role === ROLES.CLIENT;

  return (
    <form action={async (fd) => { await createUserByAdmin(fd); onSubmitted(); }} className="grid gap-4 sm:grid-cols-2">
      <Field label="Nome" name="name" required />
      <Field label="Username" name="username" required minLength={3} />
      <Field label={isClient ? "E-mail (opcional)" : "E-mail"} name="email" type="email" required={!isClient} />
      {!isClient && <Field label="OAB (opcional)" name="oab" />}
      <Field label="Senha inicial" name="password" type="password" minLength={6} required />
      <div>
        <label className={labelCls}>Papel</label>
        <select name="role" required value={role} onChange={(e) => setRole(e.target.value)} className={inputCls}>
          <option value={ROLES.MANAGER}>Sócio / Gestor</option>
          <option value={ROLES.USER}>Advogado / Colaborador</option>
          <option value={ROLES.CLIENT}>Cliente</option>
        </select>
      </div>
      {(role === ROLES.USER || role === ROLES.MANAGER) && <AgendaColorField />}
      {canSelectCompany ? (
        <div className="sm:col-span-2">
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
        <SubmitBtn>Criar usuário</SubmitBtn>
      </div>
    </form>
  );
}

function UserEditForm({ user, companies, canSelectCompany, onSubmitted }: { user: UserItem; companies: Company[]; canSelectCompany: boolean; onSubmitted: () => void }) {
  const [role, setRole] = useState(user.role);
  const isClient = role === ROLES.CLIENT;
  const agendaDefault: AgendaUserColorKey =
    user.agendaColor && isAgendaUserColorKey(user.agendaColor) ? user.agendaColor : "sky";
  const shouldShowAgendaColor = role === ROLES.USER || role === ROLES.MANAGER;

  return (
    <form action={async (fd) => { await updateUserByAdmin(fd); onSubmitted(); }} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={user.id} />
      <Field label="Nome" name="name" required defaultValue={user.name} />
      <Field label="Username" name="username" required minLength={3} defaultValue={user.username} />
      <Field label={isClient ? "E-mail (opcional)" : "E-mail"} name="email" type="email" required={!isClient} defaultValue={user.email ?? ""} />
      {!isClient && <Field label="OAB (opcional)" name="oab" defaultValue={user.oab ?? ""} />}
      <div>
        <label className={labelCls}>Papel</label>
        <select name="role" required value={role} onChange={(e) => setRole(e.target.value)} className={inputCls}>
          <option value={ROLES.MANAGER}>Sócio / Gestor</option>
          <option value={ROLES.USER}>Advogado / Colaborador</option>
          <option value={ROLES.CLIENT}>Cliente</option>
        </select>
      </div>
      {shouldShowAgendaColor && <AgendaColorField key={`${user.id}-${role}`} defaultKey={agendaDefault} />}
      <input type="hidden" name="agendaColor" value={agendaDefault} />
      <div>
        <label className={labelCls}>Escritório</label>
        {!canSelectCompany && <input type="hidden" name="companyId" value={user.companyId ?? ""} />}
        <select name="companyId" required defaultValue={user.companyId ?? ""} disabled={!canSelectCompany} className={`${inputCls} disabled:cursor-not-allowed disabled:opacity-60`}>
          <option value="">Selecione...</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div className="sm:col-span-2 flex justify-end pt-2">
        <SubmitBtn>Salvar alterações</SubmitBtn>
      </div>
    </form>
  );
}

function AgendaColorField({ defaultKey = "sky" }: { defaultKey?: AgendaUserColorKey }) {
  const initial: AgendaUserColorKey = defaultKey && isAgendaUserColorKey(defaultKey) ? defaultKey : "sky";
  return (
    <div className="sm:col-span-2">
      <label className={labelCls}>Cor na agenda</label>
      <div className="mt-1 grid grid-cols-4 gap-2">
        {AGENDA_USER_COLOR_KEYS.map((key) => (
          <label key={key} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 transition hover:border-brand-200">
            <input type="radio" name="agendaColor" value={key} defaultChecked={key === initial} required className="h-4 w-4 shrink-0 accent-brand" />
            <span className={`h-4 w-4 rounded-full ring-2 ring-offset-2 ${AGENDA_USER_COLOR_SWATCH[key]}`} aria-hidden="true" />
          </label>
        ))}
      </div>
    </div>
  );
}

/* ── Shared UI ── */

const inputCls = "mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/10";
const labelCls = "block text-xs font-semibold uppercase tracking-wide text-slate-500";

function Field({ label, name, type = "text", required, minLength, defaultValue }: { label: string; name: string; type?: string; required?: boolean; minLength?: number; defaultValue?: string }) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      <input name={name} type={type} required={required} minLength={minLength} defaultValue={defaultValue} className={inputCls} />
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

function PlusIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>; }
function EditIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z"/></svg>; }
function TrashIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>; }
function UserEmptyIcon() { return <svg className="h-10 w-10 text-slate-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 7.5a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0115 0"/></svg>; }

"use client";

import { createUserByAdmin, deleteUserByAdmin, setUserPasswordByAdmin, updateUserByAdmin } from "@/app/actions/users";
import {
  AGENDA_USER_COLOR_KEYS,
  AGENDA_USER_COLOR_SWATCH,
  type AgendaUserColorKey,
  isAgendaUserColorKey,
} from "@/lib/agenda-user-colors";
import { ROLES } from "@/lib/roles";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { useMemo, useState } from "react";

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

type FilterKey = "todos" | "profissionais" | "clientes";

const PROFESSIONAL_ROLES = new Set([ROLES.MANAGER, ROLES.USER]);

export function UsersCrud({ users, companies, canSelectCompany }: { users: UserItem[]; companies: Company[]; canSelectCompany: boolean }) {
  const [openCreate, setOpenCreate] = useState(false);
  const [editing, setEditing] = useState<UserItem | null>(null);
  const [deleting, setDeleting] = useState<UserItem | null>(null);
  const [filter, setFilter] = useState<FilterKey>("profissionais");

  const filtered = useMemo(() => {
    if (filter === "profissionais") return users.filter((u) => (PROFESSIONAL_ROLES as Set<string>).has(u.role));
    if (filter === "clientes") return users.filter((u) => u.role === ROLES.CLIENT);
    return users;
  }, [users, filter]);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-6 py-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Usuários</h2>
          <p className="mt-0.5 text-sm text-slate-400 dark:text-slate-500">
            {filtered.length} {filtered.length === 1 ? "usuário" : "usuários"} · {users.length} no total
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

      {/* ── Filter bar ── */}
      <div className="border-b border-slate-100 dark:border-slate-800 px-5 py-3">
        <div className="flex gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-1">
          {(["profissionais", "clientes", "todos"] as FilterKey[]).map((key) => {
            const labels: Record<FilterKey, string> = { profissionais: "Profissionais", clientes: "Clientes", todos: "Todos" };
            const icons: Record<FilterKey, React.ReactNode> = {
              profissionais: <BriefcaseIcon />,
              clientes: <ClientIcon />,
              todos: <UsersIcon />,
            };
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-all ${
                  filter === key
                    ? "bg-white dark:bg-slate-700 text-brand shadow-sm ring-1 ring-slate-200 dark:ring-slate-600"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                }`}
              >
                {icons[key]}
                <span className="hidden sm:inline">{labels[key]}</span>
                <span className="sm:hidden">{labels[key].slice(0, 4)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Card list ── */}
      <div>
        {users.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <UserEmptyIcon />
            <p className="text-sm font-medium text-slate-500">Nenhum usuário cadastrado</p>
            <p className="text-xs text-slate-400">Clique em &ldquo;Novo usuário&rdquo; para adicionar</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <UserEmptyIcon />
            <p className="text-sm font-medium text-slate-500">Nenhum usuário nesta categoria</p>
          </div>
        ) : (
          <>
            {/* Header de colunas — visível só em sm+ */}
            <div className="hidden sm:flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 px-5 pb-2 pt-1">
              <div className="h-9 w-9 shrink-0" />
              <div className="min-w-0 flex-1 grid grid-cols-3 gap-x-6">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Usuário</span>
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Contato</span>
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Cor na agenda</span>
              </div>
              <div className="w-[60px] shrink-0 text-right">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Ações</span>
              </div>
            </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((u) => {
              const initials = u.name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
              return (
                <div key={u.id} className="flex items-center gap-3 px-5 py-4 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand">
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1 grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-0.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{u.name}</p>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${ROLE_COLORS[u.role] ?? "bg-slate-100 text-slate-600"}`}>
                          {ROLE_LABELS[u.role] ?? u.role}
                        </span>
                      </div>
                      {u.companyName && <p className="truncate text-xs text-slate-400 dark:text-slate-500">{u.companyName}</p>}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">@{u.username}{u.oab ? ` · OAB: ${u.oab}` : ""}</p>
                      <p className="truncate text-xs text-slate-400 dark:text-slate-500">{u.email ?? <span className="text-slate-300 dark:text-slate-600">Sem e-mail</span>}</p>
                    </div>
                    <div className="min-w-0 flex items-center gap-2">
                      {u.agendaColor && isAgendaUserColorKey(u.agendaColor) && (
                        <span className={`inline-block h-3 w-3 shrink-0 rounded-full ring-1 ring-slate-200 ring-offset-1 ${AGENDA_USER_COLOR_SWATCH[u.agendaColor]}`} />
                      )}
                    </div>
                  </div>
                  {u.role !== ROLES.ADMIN && (
                    <div className="flex shrink-0 gap-1">
                      <button type="button" onClick={() => setEditing(u)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-brand-50 hover:text-brand" title="Editar">
                        <EditIcon />
                      </button>
                      <button type="button" onClick={() => setDeleting(u)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500" title="Excluir">
                        <TrashIcon />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          </>
        )}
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
    <div className="grid gap-6">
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
      <ResetPasswordSection userId={user.id} userName={user.name} />
    </div>
  );
}

function ResetPasswordSection({ userId, userName }: { userId: string; userName: string }) {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);
  const [showPw, setShowPw] = useState(false);

  async function handleSubmit(formData: FormData) {
    setError(null);
    setSuccess(false);
    setPending(true);
    try {
      await setUserPasswordByAdmin(formData);
      setSuccess(true);
      const form = document.getElementById(`reset-pw-${userId}`) as HTMLFormElement | null;
      form?.reset();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao redefinir a senha");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 p-4">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Redefinir senha</h3>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
        Defina uma nova senha de acesso para <span className="font-medium">{userName}</span>. O usuário não precisa estar online.
      </p>
      <form id={`reset-pw-${userId}`} action={handleSubmit} className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <input type="hidden" name="id" value={userId} />
        <div>
          <label className={labelCls}>Nova senha</label>
          <div className="relative">
            <input
              type={showPw ? "text" : "password"}
              name="newPassword"
              required
              minLength={6}
              autoComplete="new-password"
              placeholder="Mínimo de 6 caracteres"
              className={`${inputCls} pr-11`}
            />
            <button
              type="button"
              onClick={() => setShowPw((s) => !s)}
              aria-label={showPw ? "Ocultar senha" : "Mostrar senha"}
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-400 hover:text-slate-700"
            >
              {showPw ? (
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 4.22-5.18" />
                  <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-3.16 4.19" />
                  <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                  <path d="M2 2l20 20" />
                </svg>
              ) : (
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </button>
          </div>
        </div>
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Salvando..." : "Definir senha"}
        </button>
      </form>
      {error && (
        <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
      )}
      {success && (
        <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          Senha redefinida com sucesso.
        </p>
      )}
    </div>
  );
}

function AgendaColorField({ defaultKey = "sky" }: { defaultKey?: AgendaUserColorKey }) {
  const initial: AgendaUserColorKey = defaultKey && isAgendaUserColorKey(defaultKey) ? defaultKey : "sky";
  return (
    <div className="sm:col-span-2">
      <label className={labelCls}>Cor na agenda</label>
      <div className="mt-1 grid grid-cols-4 gap-2">
        {AGENDA_USER_COLOR_KEYS.map((key) => (
          <label key={key} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 transition hover:border-brand-200">
            <input type="radio" name="agendaColor" value={key} defaultChecked={key === initial} required className="h-4 w-4 shrink-0 accent-brand" />
            <span className={`h-4 w-4 rounded-full ring-2 ring-offset-2 ${AGENDA_USER_COLOR_SWATCH[key]}`} aria-hidden="true" />
          </label>
        ))}
      </div>
    </div>
  );
}

/* ── Shared UI ── */

const inputCls = "mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none transition focus:border-brand focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-brand/10";
const labelCls = "block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400";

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
function BriefcaseIcon() { return <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>; }
function ClientIcon() { return <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>; }
function UsersIcon() { return <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3z"/><path d="M8 11c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3z"/><path d="M8 13c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/><path d="M16 13c-.29 0-.62.02-.97.05C16.19 13.89 17 15.02 17 17v2h7v-2c0-2.66-5.33-4-8-4z"/></svg>; }

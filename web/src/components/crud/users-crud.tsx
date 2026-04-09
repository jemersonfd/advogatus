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
  id: string;
  name: string;
  username: string;
  email: string | null;
  oab: string | null;
  role: string;
  companyId: string | null;
  companyName: string | null;
  agendaColor: string | null;
};

const ROLE_LABELS: Record<string, string> = {
  [ROLES.ADMIN]: "Admin",
  [ROLES.MANAGER]: "Sócio / Gestor",
  [ROLES.USER]: "Advogado / Colaborador",
  [ROLES.CLIENT]: "Cliente",
};

export function UsersCrud({
  users,
  companies,
  canSelectCompany,
}: {
  users: UserItem[];
  companies: Company[];
  canSelectCompany: boolean;
}) {
  const [openCreate, setOpenCreate] = useState(false);
  const [editing, setEditing] = useState<UserItem | null>(null);
  const [deleting, setDeleting] = useState<UserItem | null>(null);

  return (
    <section className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-zinc-800">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Listagem de usuários</h2>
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
            <th className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">OAB</th>
            <th className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">Agenda</th>
            <th className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">Papel</th>
            <th className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">Escritório</th>
            <th className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300 text-right">Ações</th>
          </tr>
        </thead>
        <tbody>
          {users.length === 0 && (
            <tr>
              <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                Nenhum usuário cadastrado.
              </td>
            </tr>
          )}
          {users.map((u) => (
            <tr key={u.id} className="border-b border-slate-100 dark:border-zinc-800">
              <td className="px-4 py-3 text-slate-900 dark:text-white">{u.name}</td>
              <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{u.username}</td>
              <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{u.email ?? "—"}</td>
              <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{u.oab ?? "—"}</td>
              <td className="px-4 py-3">
                {u.role === ROLES.USER && u.agendaColor && isAgendaUserColorKey(u.agendaColor) ? (
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full ring-2 ring-slate-200 ring-offset-2 ring-offset-white dark:ring-zinc-600 dark:ring-offset-zinc-900 ${AGENDA_USER_COLOR_SWATCH[u.agendaColor]}`}
                    title={AGENDA_USER_COLOR_LABELS[u.agendaColor]}
                  />
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </td>
              <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                {ROLE_LABELS[u.role] ?? u.role}
              </td>
              <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{u.companyName ?? "—"}</td>
              <td className="px-4 py-3">
                <div className="flex justify-end gap-2">
                  {u.role !== ROLES.ADMIN && (
                    <>
                      <button
                        type="button"
                        onClick={() => setEditing(u)}
                        className="rounded-md p-2 text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        title="Editar"
                      >
                        <EditIcon />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(u)}
                        className="rounded-md p-2 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                        title="Excluir"
                      >
                        <TrashIcon />
                      </button>
                    </>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <AppModal open={openCreate} onClose={() => setOpenCreate(false)} title="Adicionar usuário">
        <UserCreateForm
          companies={companies}
          canSelectCompany={canSelectCompany}
          onSubmitted={() => setOpenCreate(false)}
        />
      </AppModal>

      <AppModal open={!!editing} onClose={() => setEditing(null)} title="Editar usuário">
        {editing && (
          <UserEditForm
            user={editing}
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
            ? `Deseja realmente excluir o usuário "${deleting.name}"? Esta ação não poderá ser desfeita.`
            : ""
        }
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          const fd = new FormData();
          fd.set("id", deleting.id);
          void deleteUserByAdmin(fd);
          setDeleting(null);
        }}
      />
    </section>
  );
}

function UserCreateForm({
  companies,
  canSelectCompany,
  onSubmitted,
}: {
  companies: Company[];
  canSelectCompany: boolean;
  onSubmitted: () => void;
}) {
  const defaultCompanyId = !canSelectCompany && companies.length === 1 ? companies[0].id : "";
  const [role, setRole] = useState<string>(ROLES.MANAGER);
  const isClient = role === ROLES.CLIENT;

  return (
    <form
      action={async (formData) => {
        await createUserByAdmin(formData);
        onSubmitted();
      }}
      className="grid gap-4 sm:grid-cols-2"
    >
      <Field label="Nome" name="name" required />
      <Field label="Username" name="username" required minLength={3} />
      <Field
        label={isClient ? "E-mail (opcional)" : "E-mail"}
        name="email"
        type="email"
        required={!isClient}
      />
      {!isClient && <Field label="OAB (opcional)" name="oab" />}
      <Field label="Senha inicial" name="password" type="password" minLength={6} required />
      <div>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Papel</label>
        <select
          name="role"
          required
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
        >
          <option value={ROLES.MANAGER}>Sócio / Gestor (Manager)</option>
          <option value={ROLES.USER}>Advogado / Colaborador</option>
          <option value={ROLES.CLIENT}>Cliente</option>
        </select>
      </div>
      {role === ROLES.USER && <AgendaColorField />}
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
          Criar usuário
        </button>
      </div>
    </form>
  );
}

function UserEditForm({
  user,
  companies,
  canSelectCompany,
  onSubmitted,
}: {
  user: UserItem;
  companies: Company[];
  canSelectCompany: boolean;
  onSubmitted: () => void;
}) {
  const [role, setRole] = useState(user.role);
  const isClient = role === ROLES.CLIENT;
  const agendaDefaultForField: AgendaUserColorKey =
    user.role === ROLES.USER && user.agendaColor && isAgendaUserColorKey(user.agendaColor)
      ? user.agendaColor
      : "sky";

  return (
    <form
      action={async (formData) => {
        await updateUserByAdmin(formData);
        onSubmitted();
      }}
      className="grid gap-4 sm:grid-cols-2"
    >
      <input type="hidden" name="id" value={user.id} />
      <Field label="Nome" name="name" required defaultValue={user.name} />
      <Field label="Username" name="username" required minLength={3} defaultValue={user.username} />
      <Field
        label={isClient ? "E-mail (opcional)" : "E-mail"}
        name="email"
        type="email"
        required={!isClient}
        defaultValue={user.email ?? ""}
      />
      {!isClient && <Field label="OAB (opcional)" name="oab" defaultValue={user.oab ?? ""} />}
      <div>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Papel</label>
        <select
          name="role"
          required
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
        >
          <option value={ROLES.MANAGER}>Sócio / Gestor (Manager)</option>
          <option value={ROLES.USER}>Advogado / Colaborador</option>
          <option value={ROLES.CLIENT}>Cliente</option>
        </select>
      </div>
      {role === ROLES.USER && (
        <AgendaColorField
          key={`${user.id}-${role}`}
          defaultKey={role === user.role ? agendaDefaultForField : "sky"}
        />
      )}
      <div>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Escritório</label>
        {!canSelectCompany && <input type="hidden" name="companyId" value={user.companyId ?? ""} />}
        <select
          name="companyId"
          required
          defaultValue={user.companyId ?? ""}
          disabled={!canSelectCompany}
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

function AgendaColorField({ defaultKey = "sky" }: { defaultKey?: AgendaUserColorKey }) {
  const initial: AgendaUserColorKey =
    defaultKey && isAgendaUserColorKey(defaultKey) ? defaultKey : "sky";
  return (
    <div className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-zinc-700 dark:bg-zinc-900/40">
      <p className="text-sm font-medium text-slate-800 dark:text-zinc-100">Cor na agenda</p>
      <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
        Tom suave para identificar os compromissos deste advogado no calendário compartilhado.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {AGENDA_USER_COLOR_KEYS.map((key) => (
          <label
            key={key}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-medium text-slate-800 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <input
              type="radio"
              name="agendaColor"
              value={key}
              defaultChecked={key === initial}
              required
              className="h-3.5 w-3.5 shrink-0 accent-slate-900 dark:accent-white"
            />
            <span
              className={`h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-offset-1 ring-offset-white dark:ring-offset-zinc-950 ${AGENDA_USER_COLOR_SWATCH[key]}`}
            />
            <span className="min-w-0 leading-tight">{AGENDA_USER_COLOR_LABELS[key]}</span>
          </label>
        ))}
      </div>
    </div>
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

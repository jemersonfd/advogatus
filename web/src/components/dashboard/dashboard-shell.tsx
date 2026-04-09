"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ROLES } from "@/lib/roles";
import { signOutAction } from "@/app/actions/signout";

type UserNav = {
  name: string | null | undefined;
  email: string | null | undefined;
  role: string;
};

type NavIconProps = { className?: string };

const roleLabels: Record<string, string> = {
  [ROLES.ADMIN]: "Admin da plataforma",
  [ROLES.MANAGER]: "Sócio / Gestor do escritório",
  [ROLES.USER]: "Advogado / Colaborador",
  [ROLES.CLIENT]: "Cliente",
};

export function DashboardShell({
  user,
  children,
}: {
  user: UserNav;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const isAdmin = user.role === ROLES.ADMIN;
  const canManageUsers = user.role === ROLES.ADMIN || user.role === ROLES.MANAGER;

  const nav = [
    { href: "/dashboard", label: "Visão geral", icon: HomeIcon, show: true },
    { href: "/dashboard/agenda", label: "Agenda", icon: CalendarIcon, show: true },
    { href: "/dashboard/empresas", label: "Escritórios", icon: BuildingIcon, show: isAdmin },
    { href: "/dashboard/usuarios", label: "Usuários", icon: UsersIcon, show: canManageUsers },
    { href: "/dashboard/clientes", label: "Clientes", icon: ClientIcon, show: canManageUsers },
    { href: "/dashboard/configuracoes/email", label: "E-mail", icon: MailIcon, show: isAdmin },
  ].filter((i) => i.show);

  const sidebarWidth = collapsed ? "w-[72px]" : "w-56";

  return (
    <div className="flex min-h-screen bg-slate-100 dark:bg-zinc-950">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          aria-label="Fechar menu"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200 bg-white transition-all duration-200 dark:border-zinc-800 dark:bg-zinc-900 md:static md:z-0 ${
          sidebarWidth
        } ${sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-3 dark:border-zinc-800">
          {!collapsed && (
            <Link href="/dashboard" className="truncate text-sm font-semibold text-slate-900 dark:text-white">
              Advocatus
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden rounded-md p-2 text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800 md:inline-flex"
            title={collapsed ? "Expandir menu" : "Recolher menu"}
          >
            {collapsed ? "»" : "«"}
          </button>
        </div>
        <nav className="flex flex-1 flex-col gap-1 p-2">
          {nav.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center rounded-lg px-3 py-2 text-sm font-medium ${
                  active
                    ? "bg-slate-900 text-white dark:bg-white dark:text-zinc-900"
                    : "text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                } ${collapsed ? "justify-center" : "gap-2.5"}`}
                title={collapsed ? item.label : undefined}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="flex flex-1 flex-col md:min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="inline-flex rounded-md p-2 text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800 md:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir menu"
            >
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <span className="text-sm font-medium text-slate-500 dark:text-zinc-400">Painel</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-slate-900 dark:text-white">{user.name}</p>
              <p className="text-xs text-slate-500 dark:text-zinc-400">{roleLabels[user.role] ?? user.role}</p>
            </div>
            <form action={signOutAction}>
              <button
                type="submit"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-600 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                Sair
              </button>
            </form>
          </div>
        </header>
        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}

function HomeIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 3l9 7.5" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 9.75V21h13.5V9.75" />
    </svg>
  );
}

function CalendarIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 3v3M16.5 3v3M4.5 9h15" />
      <rect x="4.5" y="5.25" width="15" height="15.75" rx="2.25" />
    </svg>
  );
}

function BuildingIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 21h16.5" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 21V6.75L12 4.5l6 2.25V21" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 10.5h.01M15 10.5h.01M9 14.25h.01M15 14.25h.01" />
    </svg>
  );
}

function UsersIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 7.5a3 3 0 11-6 0 3 3 0 016 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 19.5a7.5 7.5 0 0115 0" />
    </svg>
  );
}

function ClientIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M17.982 18.725A7.488 7.488 0 0 0 12 15.75a7.488 7.488 0 0 0-5.982 2.975" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 12a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5Z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 6.75h-3M18 5.25v3" />
    </svg>
  );
}

function MailIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="3.75" y="5.25" width="16.5" height="13.5" rx="2.25" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 6l7.5 6 7.5-6" />
    </svg>
  );
}

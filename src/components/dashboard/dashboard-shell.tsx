"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ROLES } from "@/lib/roles";
import { signOutAction } from "@/app/actions/signout";
import { NotificationBell } from "@/components/dashboard/notification-bell";

type UserNav = {
  name: string | null | undefined;
  email: string | null | undefined;
  role: string;
  companyName?: string | null | undefined;
  companySlug?: string | null | undefined;
  companyId?: string | null | undefined;
  avatarUrl?: string | null | undefined;
};

type NavIconProps = { className?: string };

const roleLabels: Record<string, string> = {
  [ROLES.ADMIN]: "Admin da plataforma",
  [ROLES.MANAGER]: "Sócio / Gestor",
  [ROLES.USER]: "Advogado",
  [ROLES.CLIENT]: "Cliente",
};

const DEFAULT_GRADIENT = "linear-gradient(160deg, #0d1f32 0%, #0a2540 100%)";

const CONFIG_ROUTES = ["/dashboard/usuarios", "/dashboard/salas", "/dashboard/configuracoes/email", "/dashboard/configuracoes/aparencia", "/dashboard/configuracoes/provedores", "/dashboard/configuracoes/credenciais"];

function getInitials(name: string | null | undefined) {
  return (name ?? "?")
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

function UserAvatar({
  name,
  avatarUrl,
  size = "md",
  className = "",
}: {
  name: string | null | undefined;
  avatarUrl?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizeCls = size === "sm" ? "h-8 w-8 text-xs" : size === "lg" ? "h-11 w-11 text-sm" : "h-9 w-9 text-xs";
  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={name ?? "Avatar"}
        className={`${sizeCls} shrink-0 rounded-full object-cover ${className}`}
      />
    );
  }
  return (
    <div className={`${sizeCls} flex shrink-0 items-center justify-center rounded-full bg-brand-500/30 font-bold text-white ${className}`}>
      {getInitials(name)}
    </div>
  );
}

function UserMenu({ user }: { user: UserNav }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Menu da conta de ${user.name ?? "usuário"}`}
        title="Minha conta"
        className="flex items-center gap-2 rounded-full p-0.5 pl-1 pr-2 text-left transition-colors hover:bg-white/10 sm:pl-2 sm:pr-3"
      >
        <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="sm" />
        <div className="hidden text-left sm:block">
          <p className="text-sm font-semibold leading-tight text-white">{user.name}</p>
          <p className="text-[11px] leading-tight text-white/50">{roleLabels[user.role] ?? user.role}</p>
        </div>
        <ChevronDownIcon className={`hidden h-3.5 w-3.5 text-white/50 transition-transform sm:block ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
        >
          <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 dark:border-zinc-800">
            <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{user.name}</p>
              <p className="truncate text-xs text-slate-500 dark:text-zinc-400">{user.email ?? roleLabels[user.role] ?? user.role}</p>
            </div>
          </div>

          <div className="py-1">
            <Link
              href="/dashboard/perfil"
              onClick={() => setOpen(false)}
              role="menuitem"
              className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <UserIcon className="h-4 w-4 text-slate-400 dark:text-zinc-500" />
              Meu perfil
            </Link>
          </div>

          <div className="border-t border-slate-100 py-1 dark:border-zinc-800">
            <form action={signOutAction}>
              <button
                type="submit"
                role="menuitem"
                className="flex w-full items-center gap-3 px-4 py-2 text-sm text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
              >
                <LogoutIcon className="h-4 w-4" />
                Sair
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function UserIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

export function DashboardShell({
  user,
  children,
  sidebarGradient,
  logoUrl,
}: {
  user: UserNav;
  children: React.ReactNode;
  sidebarGradient?: string;
  logoUrl?: string;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [configOpen, setConfigOpen] = useState(() => CONFIG_ROUTES.some((r) => pathname.startsWith(r)));

  const isAdmin = user.role === ROLES.ADMIN;
  const isClient = user.role === ROLES.CLIENT;
  const canManageUsers = user.role === ROLES.ADMIN || user.role === ROLES.MANAGER;
  const canSeeTasks = user.role !== ROLES.CLIENT;
  const canSeeClients = user.role !== ROLES.CLIENT;
  const canCustomizeTheme = user.role === ROLES.ADMIN || user.role === ROLES.MANAGER;

  const gradient = sidebarGradient ?? DEFAULT_GRADIENT;

  const configGroupActive = CONFIG_ROUTES.some((r) => pathname.startsWith(r));

  useEffect(() => {
    if (configGroupActive) setConfigOpen(true);
  }, [configGroupActive]);

  const nav = [
    { href: "/dashboard", label: "Página Inicial", icon: HomeIcon },
    { href: "/dashboard/agenda", label: "Agenda", icon: CalendarIcon },
    ...(canSeeTasks ? [{ href: "/dashboard/tarefas", label: "Tarefas", icon: KanbanIcon }] : []),
    ...(canSeeTasks ? [{ href: "/dashboard/processos", label: "Processos", icon: ProcessIcon }] : []),
    // Cliente acessa "Meu Processo" pelo card do hub em /dashboard, não pelo sidebar.
    ...(isAdmin ? [{ href: "/dashboard/empresas", label: "Escritórios", icon: BuildingIcon }] : []),
    ...(canSeeClients ? [{ href: "/dashboard/clientes", label: "Clientes", icon: ClientIcon }] : []),
  ];

  const configSubItems = [
    ...(canManageUsers ? [{ href: "/dashboard/usuarios", label: "Usuários", icon: UsersIcon }] : []),
    ...(canSeeTasks ? [{ href: "/dashboard/salas", label: "Salas", icon: RoomIcon }] : []),
    ...(canCustomizeTheme ? [{ href: "/dashboard/configuracoes/email", label: "E-mail", icon: MailIcon }] : []),
    ...(canCustomizeTheme ? [{ href: "/dashboard/configuracoes/provedores", label: "Provedores de Dados", icon: DatabaseIcon }] : []),
    ...(canSeeTasks ? [{ href: "/dashboard/configuracoes/credenciais", label: "Credenciais", icon: UserIcon }] : []),
    ...(canCustomizeTheme ? [{ href: "/dashboard/configuracoes/aparencia", label: "Aparência", icon: PaletteIcon }] : []),
  ];

  const showConfigGroup = configSubItems.length > 0;

  const sidebarWidth = collapsed ? "w-[68px]" : "w-60";

  function handleConfigClick() {
    if (collapsed) {
      setCollapsed(false);
      setConfigOpen(true);
    } else {
      setConfigOpen((o) => !o);
    }
  }

  return (
    <div className="flex min-h-screen bg-slate-100 dark:bg-zinc-950">
      {!isClient && sidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          aria-label="Fechar menu"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── Sidebar (oculta para CLIENT — navegação é via hub em /dashboard) ── */}
      {!isClient && (
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col transition-all duration-200 md:sticky md:top-0 md:z-0 md:h-screen md:shrink-0 ${sidebarWidth} ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
        style={{ background: gradient }}
      >
        {/* Logo */}
        <div className={`flex h-16 shrink-0 items-center border-b border-white/10 ${collapsed ? "justify-center px-2" : "gap-3 px-5"}`}>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 shadow-sm overflow-hidden">
            {logoUrl ? (
              <img src={logoUrl} alt="Logo" className="h-full w-full object-contain p-0.5" />
            ) : (
              <ScaleIcon className="h-4 w-4 text-white" />
            )}
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-wide text-white">{user.companyName ?? "Jurídico Online"}</p>
              <p className="truncate text-[10px] font-medium uppercase tracking-widest text-white/50">Gestão jurídica</p>
            </div>
          )}
        </div>

        {/* Nav */}
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-4">
          {!collapsed && (
            <p className="mb-2 px-2 text-[9px] font-bold uppercase tracking-widest text-white/30">Menu</p>
          )}
          {nav.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`group relative flex items-center rounded-xl py-2.5 text-sm font-medium transition-all ${
                  collapsed ? "justify-center px-2" : "gap-3 px-3"
                } ${
                  active
                    ? "bg-white/10 text-white shadow-sm"
                    : "text-white/60 hover:bg-white/5 hover:text-white/90"
                }`}
                title={collapsed ? item.label : undefined}
              >
                {active && (
                  <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r-full bg-brand-500" />
                )}
                <Icon className={`h-[18px] w-[18px] shrink-0 transition-colors ${active ? "text-brand-500" : "text-white/50 group-hover:text-white/80"}`} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}

          {/* ── Configurações group ── */}
          {showConfigGroup && (
            <div className="mt-0.5">
              <button
                type="button"
                onClick={handleConfigClick}
                aria-expanded={configOpen}
                title={collapsed ? "Configurações" : undefined}
                className={`group relative flex w-full items-center rounded-xl py-2.5 text-sm font-medium transition-all ${
                  collapsed ? "justify-center px-2" : "gap-3 px-3"
                } ${
                  configGroupActive
                    ? "bg-white/10 text-white shadow-sm"
                    : "text-white/60 hover:bg-white/5 hover:text-white/90"
                }`}
              >
                {configGroupActive && (
                  <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r-full bg-brand-500" />
                )}
                <GearIcon className={`h-[18px] w-[18px] shrink-0 transition-colors ${configGroupActive ? "text-brand-500" : "text-white/50 group-hover:text-white/80"}`} />
                {!collapsed && (
                  <>
                    <span className="flex-1 truncate text-left">Configurações</span>
                    <ChevronDownIcon
                      className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${configOpen ? "rotate-180" : ""} ${configGroupActive ? "text-white/70" : "text-white/30 group-hover:text-white/60"}`}
                    />
                  </>
                )}
              </button>

              {/* Submenus */}
              {!collapsed && configOpen && (
                <div className="mt-0.5 flex flex-col gap-0.5 pl-3">
                  {configSubItems.map((item) => {
                    const active = pathname === item.href;
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setSidebarOpen(false)}
                        className={`group relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-all ${
                          active
                            ? "bg-white/10 text-white shadow-sm"
                            : "text-white/50 hover:bg-white/5 hover:text-white/80"
                        }`}
                      >
                        {active && (
                          <span className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-r-full bg-brand-500" />
                        )}
                        <Icon className={`h-4 w-4 shrink-0 ${active ? "text-brand-500" : "text-white/40 group-hover:text-white/70"}`} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Bottom: user + collapse */}
        <div className="shrink-0 border-t border-white/10">
          {!collapsed && (
            <Link
              href="/dashboard/perfil"
              onClick={() => setSidebarOpen(false)}
              title="Meu perfil"
              className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-white/5"
            >
              <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">{user.name}</p>
                <p className="truncate text-[10px] text-white/40">{roleLabels[user.role] ?? user.role}</p>
              </div>
            </Link>
          )}
          {collapsed && (
            <Link
              href="/dashboard/perfil"
              onClick={() => setSidebarOpen(false)}
              title="Meu perfil"
              className="flex justify-center py-3 transition-colors hover:bg-white/5"
            >
              <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="sm" />
            </Link>
          )}

          {/* Collapse toggle */}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className={`hidden w-full items-center border-t border-white/10 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-widest text-white/30 transition-colors hover:text-white/60 md:flex ${collapsed ? "justify-center" : "gap-2"}`}
          >
            {collapsed ? (
              <ChevronRightIcon className="h-3 w-3" />
            ) : (
              <>
                <ChevronLeftIcon className="h-3 w-3" />
                <span>Recolher</span>
              </>
            )}
          </button>
        </div>
      </aside>
      )}

      {/* ── Main ── */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-white/10 px-4"
          style={{ background: gradient }}
        >
          <div className="flex items-center gap-3">
            {!isClient && (
              <button
                type="button"
                className="inline-flex rounded-md p-2 text-white/60 hover:bg-white/10 hover:text-white md:hidden"
                onClick={() => setSidebarOpen(true)}
                aria-label="Abrir menu"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            {!isClient && <NotificationBell />}
            <UserMenu user={user} />
          </div>
        </header>
        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}

/* ── Icons ── */
function HomeIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 10.5L12 3l9 7.5" />
      <path d="M5.25 9.75V21h13.5V9.75" />
    </svg>
  );
}

function CalendarIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="4.5" y="5.25" width="15" height="15.75" rx="2.25" />
      <path d="M7.5 3v3M16.5 3v3M4.5 9h15" />
    </svg>
  );
}

function BuildingIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3.75 21h16.5M6 21V6.75L12 4.5l6 2.25V21" />
      <path d="M9 10.5h.01M15 10.5h.01M9 14.25h.01M15 14.25h.01" />
    </svg>
  );
}

function UsersIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M15.75 7.5a3 3 0 11-6 0 3 3 0 016 0z" />
      <path d="M4.5 19.5a7.5 7.5 0 0115 0" />
    </svg>
  );
}

function ClientIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.982 18.725A7.488 7.488 0 0 0 12 15.75a7.488 7.488 0 0 0-5.982 2.975" />
      <path d="M12 12a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5Z" />
      <path d="M19.5 6.75h-3M18 5.25v3" />
    </svg>
  );
}

function ContactsIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z" />
    </svg>
  );
}

function MailIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.75" y="5.25" width="16.5" height="13.5" rx="2.25" />
      <path d="M4.5 6l7.5 6 7.5-6" />
    </svg>
  );
}


function GavelIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="m14 13-7.5 7.5a2.121 2.121 0 1 1-3-3L11 10" />
      <path d="m16 16 6-6" />
      <path d="m8 8 6-6" />
      <path d="m9 7 8 8" />
      <path d="m21 11-8-8" />
    </svg>
  );
}

function PaletteIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2C6.477 2 2 6.477 2 12c0 4.236 2.636 7.855 6.356 9.312-.16-.444-.246-.917-.246-1.415 0-2.073 1.673-3.75 3.75-3.75h1.696c1.044 0 1.851-.77 1.851-1.724 0-.449-.196-.877-.546-1.18C13.46 12.29 12 10.3 12 8c0-3.314 2.686-6 6-6-.022 0-.044.002-.066.003A9.963 9.963 0 0 0 12 2z" />
      <circle cx="6.5" cy="11.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="8.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="14" cy="5.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="18" cy="8" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function DatabaseIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M3 5v6c0 1.657 4.03 3 9 3s9-1.343 9-3V5" />
      <path d="M3 11v6c0 1.657 4.03 3 9 3s9-1.343 9-3v-6" />
    </svg>
  );
}

function ScaleIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v18M3 6l9-3 9 3M5 10l-2 6h4l-2-6zM19 10l-2 6h4l-2-6z" />
      <path d="M3 20h18" />
    </svg>
  );
}

function LogoutIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15" />
      <path d="M18 12H9m9 0l-3-3m3 3l-3 3" />
    </svg>
  );
}

function ChevronLeftIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

function ChevronRightIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18l6-6-6-6" />
    </svg>
  );
}

function ChevronDownIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function KanbanIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="5" height="18" rx="1.5" />
      <rect x="10" y="3" width="5" height="12" rx="1.5" />
      <rect x="17" y="3" width="4" height="8" rx="1.5" />
    </svg>
  );
}

function RoomIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18M9 21V9" />
    </svg>
  );
}

function DocumentIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </svg>
  );
}

function ProcessIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <path d="M9 12h6M9 16h4" />
    </svg>
  );
}

function GearIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

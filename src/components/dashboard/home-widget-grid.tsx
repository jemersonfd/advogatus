"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type NavIconProps = { className?: string };

export type WidgetId =
  | "agenda"
  | "tarefas"
  | "processos"
  | "clientes"
  | "documentos"
  | "contatos"
  | "usuarios"
  | "salas"
  | "empresas"
  | "novo-processo"
  | "novo-compromisso"
  | "novo-cliente"
  | "config-email"
  | "config-pje"
  | "config-aparencia";

type WidgetDef = {
  id: WidgetId;
  label: string;
  description: string;
  href: string;
  icon: (props: NavIconProps) => React.ReactElement;
  roles: string[];
};

const ALL_WIDGETS: WidgetDef[] = [
  {
    id: "agenda",
    label: "Agenda",
    description: "Compromissos e eventos",
    href: "/dashboard/agenda",
    icon: CalendarIcon,
    roles: ["ADMIN", "MANAGER", "USER"],
  },
  {
    id: "tarefas",
    label: "Tarefas",
    description: "Quadro Kanban",
    href: "/dashboard/tarefas",
    icon: KanbanIcon,
    roles: ["ADMIN", "MANAGER", "USER"],
  },
  {
    id: "processos",
    label: "Processos",
    description: "Gestão de processos",
    href: "/dashboard/processos",
    icon: ProcessIcon,
    roles: ["ADMIN", "MANAGER", "USER"],
  },
  {
    id: "clientes",
    label: "Clientes",
    description: "Cadastro de clientes",
    href: "/dashboard/clientes",
    icon: ClientIcon,
    roles: ["ADMIN", "MANAGER", "USER"],
  },
  {
    id: "documentos",
    label: "Documentos",
    description: "Arquivos e contratos",
    href: "/dashboard/documentos",
    icon: DocumentIcon,
    roles: ["ADMIN", "MANAGER", "USER"],
  },
  {
    id: "contatos",
    label: "Contatos",
    description: "Agenda de contatos",
    href: "/dashboard/contatos",
    icon: ContactsIcon,
    roles: ["ADMIN", "MANAGER", "USER"],
  },
  {
    id: "usuarios",
    label: "Usuários",
    description: "Gerenciar equipe",
    href: "/dashboard/usuarios",
    icon: UsersIcon,
    roles: ["ADMIN", "MANAGER"],
  },
  {
    id: "salas",
    label: "Salas",
    description: "Reserva de salas",
    href: "/dashboard/salas",
    icon: RoomIcon,
    roles: ["ADMIN", "MANAGER", "USER"],
  },
  {
    id: "empresas",
    label: "Escritórios",
    description: "Gestão de escritórios",
    href: "/dashboard/empresas",
    icon: BuildingIcon,
    roles: ["ADMIN"],
  },
  {
    id: "novo-processo",
    label: "Novo Processo",
    description: "Cadastrar processo",
    href: "/dashboard/processos?new=1",
    icon: NewProcessIcon,
    roles: ["ADMIN", "MANAGER", "USER"],
  },
  {
    id: "novo-compromisso",
    label: "Novo Compromisso",
    description: "Agendar compromisso",
    href: "/dashboard/agenda?new=1",
    icon: NewEventIcon,
    roles: ["ADMIN", "MANAGER", "USER"],
  },
  {
    id: "novo-cliente",
    label: "Novo Cliente",
    description: "Cadastrar cliente",
    href: "/dashboard/clientes?new=1",
    icon: NewClientIcon,
    roles: ["ADMIN", "MANAGER", "USER"],
  },
  {
    id: "config-email",
    label: "Config. E-mail",
    description: "SMTP e Gmail",
    href: "/dashboard/configuracoes/email",
    icon: MailIcon,
    roles: ["ADMIN", "MANAGER"],
  },
  {
    id: "config-pje",
    label: "Integração PJe",
    description: "DataJud e MNI",
    href: "/dashboard/configuracoes/pje",
    icon: GavelIcon,
    roles: ["ADMIN", "MANAGER"],
  },
  {
    id: "config-aparencia",
    label: "Aparência",
    description: "Tema e cores",
    href: "/dashboard/configuracoes/aparencia",
    icon: PaletteIcon,
    roles: ["ADMIN", "MANAGER"],
  },
];

const DEFAULTS_BY_ROLE: Record<string, WidgetId[]> = {
  ADMIN: ["agenda", "tarefas", "processos", "clientes", "documentos", "contatos", "usuarios", "empresas", "novo-processo", "novo-compromisso"],
  MANAGER: ["agenda", "tarefas", "processos", "clientes", "documentos", "contatos", "usuarios", "salas", "novo-processo", "novo-compromisso"],
  USER: ["agenda", "tarefas", "processos", "clientes", "documentos", "contatos", "salas", "novo-processo", "novo-compromisso", "novo-cliente"],
};

function storageKey(userId: string) {
  return `home-widgets-v1-${userId}`;
}

const MAX_WIDGETS = 10;

function loadPrefs(userId: string, role: string): WidgetId[] | null {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (raw !== null) {
      const parsed = JSON.parse(raw) as WidgetId[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function savePrefs(userId: string, ids: WidgetId[]) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function HomeWidgetGrid({ userId, role }: { userId: string; role: string }) {
  const available = ALL_WIDGETS.filter((w) => w.roles.includes(role));
  const defaults = DEFAULTS_BY_ROLE[role] ?? DEFAULTS_BY_ROLE.MANAGER;

  const availIds = new Set(available.map((w) => w.id));

  function sanitize(ids: WidgetId[]) {
    return ids.filter((id) => availIds.has(id)).slice(0, MAX_WIDGETS);
  }

  const [visibleIds, setVisibleIds] = useState<WidgetId[]>(() => {
    if (typeof window === "undefined") return sanitize(defaults);
    const loaded = loadPrefs(userId, role);
    if (loaded === null) return sanitize(defaults);
    return sanitize(loaded);
  });

  useEffect(() => {
    const loaded = loadPrefs(userId, role);
    if (loaded === null) {
      setVisibleIds(sanitize(defaults));
    } else {
      setVisibleIds(sanitize(loaded));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, role]);

  const [customizing, setCustomizing] = useState(false);

  function hide(id: WidgetId) {
    const next = visibleIds.filter((v) => v !== id);
    setVisibleIds(next);
    savePrefs(userId, next);
  }

  function applyCustomization(ids: WidgetId[]) {
    setVisibleIds(ids);
    savePrefs(userId, ids);
    setCustomizing(false);
  }

  const visibleWidgets = visibleIds
    .map((id) => available.find((w) => w.id === id))
    .filter(Boolean) as WidgetDef[];

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Página Inicial</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">Seus atalhos rápidos. Personalize como quiser.</p>
        </div>
        <button
          type="button"
          onClick={() => setCustomizing(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <GearIcon className="h-4 w-4" />
          Personalizar
        </button>
      </div>

      {visibleWidgets.length === 0 ? (
        <div className="mt-10 flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 py-16 text-center dark:border-zinc-700 dark:bg-zinc-900/50">
          <p className="text-sm text-slate-500 dark:text-zinc-400">Nenhum atalho visível. Clique em "Personalizar" para adicionar.</p>
          <button
            type="button"
            onClick={() => setCustomizing(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-90"
          >
            <GearIcon className="h-4 w-4" />
            Personalizar atalhos
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {visibleWidgets.map((w) => (
            <WidgetCard key={w.id} widget={w} onHide={() => hide(w.id)} />
          ))}
        </div>
      )}

      {customizing && (
        <CustomizePanel
          available={available}
          current={visibleIds}
          defaults={defaults}
          onSave={applyCustomization}
          onClose={() => setCustomizing(false)}
        />
      )}
    </div>
  );
}

function WidgetCard({ widget, onHide }: { widget: WidgetDef; onHide: () => void }) {
  const Icon = widget.icon;
  return (
    <div className="group relative">
      <Link
        href={widget.href}
        className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand/30 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-brand/40"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand/10 text-brand dark:bg-brand/20">
          <Icon className="h-6 w-6" />
        </div>
        <div className="text-center">
          <p className="text-sm font-semibold leading-tight text-slate-800 dark:text-zinc-100">{widget.label}</p>
          <p className="mt-0.5 text-[11px] leading-tight text-slate-400 dark:text-zinc-500">{widget.description}</p>
        </div>
      </Link>
      <button
        type="button"
        onClick={(e) => { e.preventDefault(); onHide(); }}
        title="Ocultar atalho"
        aria-label={`Ocultar ${widget.label}`}
        className="absolute right-1.5 top-1.5 hidden h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-slate-400 opacity-0 transition hover:bg-red-100 hover:text-red-500 group-hover:flex group-hover:opacity-100 dark:bg-zinc-800 dark:text-zinc-500 dark:hover:bg-red-500/20 dark:hover:text-red-400"
      >
        <XIcon className="h-3 w-3" />
      </button>
    </div>
  );
}

function CustomizePanel({
  available,
  current,
  defaults,
  onSave,
  onClose,
}: {
  available: WidgetDef[];
  current: WidgetId[];
  defaults: WidgetId[];
  onSave: (ids: WidgetId[]) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<WidgetId[]>([...current]);
  const backdropRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  function toggle(id: WidgetId) {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_WIDGETS) return prev;
      return [...prev, id];
    });
  }

  function moveUp(idx: number) {
    if (idx === 0) return;
    setSelected((prev) => {
      const next = [...prev];
      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
      return next;
    });
  }

  function moveDown(idx: number) {
    setSelected((prev) => {
      if (idx === prev.length - 1) return prev;
      const next = [...prev];
      [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
      return next;
    });
  }

  const availableIds = new Set(available.map((w) => w.id));

  function restoreDefaults() {
    setSelected(defaults.filter((id) => availableIds.has(id)).slice(0, MAX_WIDGETS));
  }

  const notSelected = available.filter((w) => !selected.includes(w.id));

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={(e) => { if (e.target === backdropRef.current) onClose(); }}
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-xl dark:bg-zinc-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-zinc-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Personalizar atalhos</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">Escolha até {MAX_WIDGETS} atalhos e defina a ordem.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Visíveis + ordenação */}
          {selected.length > 0 && (
            <div className="px-6 pt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500">
                Visíveis ({selected.length}/{MAX_WIDGETS})
                {selected.length >= MAX_WIDGETS && (
                  <span className="ml-2 font-normal normal-case text-amber-500 dark:text-amber-400">Limite atingido</span>
                )}
              </p>
              <ul className="space-y-1">
                {selected.map((id, idx) => {
                  const w = available.find((x) => x.id === id);
                  if (!w) return null;
                  const Icon = w.icon;
                  return (
                    <li key={id} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-800/50">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand dark:bg-brand/20">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="flex-1 text-sm font-medium text-slate-800 dark:text-zinc-200">{w.label}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveUp(idx)}
                          disabled={idx === 0}
                          title="Mover para cima"
                          className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 disabled:opacity-30 dark:hover:bg-zinc-700 dark:hover:text-zinc-300"
                        >
                          <ChevronUpIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveDown(idx)}
                          disabled={idx === selected.length - 1}
                          title="Mover para baixo"
                          className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 disabled:opacity-30 dark:hover:bg-zinc-700 dark:hover:text-zinc-300"
                        >
                          <ChevronDownIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggle(id)}
                          title="Ocultar"
                          className="rounded p-1 text-slate-400 hover:bg-red-100 hover:text-red-500 dark:hover:bg-red-500/20 dark:hover:text-red-400"
                        >
                          <XIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Não selecionados */}
          {notSelected.length > 0 && (
            <div className="px-6 pb-4 pt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500">Ocultos</p>
              <ul className="space-y-1">
                {notSelected.map((w) => {
                  const Icon = w.icon;
                  return (
                    <li key={w.id} className="flex items-center gap-3 rounded-xl px-3 py-2 transition hover:bg-slate-50 dark:hover:bg-zinc-800/50">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400 dark:bg-zinc-800 dark:text-zinc-500">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="flex-1 text-sm text-slate-500 dark:text-zinc-400">{w.label}</span>
                      <button
                        type="button"
                        onClick={() => toggle(w.id)}
                        disabled={selected.length >= MAX_WIDGETS}
                        title={selected.length >= MAX_WIDGETS ? `Máximo de ${MAX_WIDGETS} atalhos atingido` : "Adicionar"}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-brand dark:hover:text-brand"
                      >
                        Adicionar
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-6 py-4 dark:border-zinc-800">
          <button
            type="button"
            onClick={restoreDefaults}
            className="text-xs text-slate-400 underline-offset-2 hover:text-slate-600 hover:underline dark:text-zinc-500 dark:hover:text-zinc-300"
          >
            Restaurar padrões
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => onSave(selected)}
              className="rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90"
            >
              Salvar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Icons ── */
function CalendarIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="4.5" y="5.25" width="15" height="15.75" rx="2.25" />
      <path d="M7.5 3v3M16.5 3v3M4.5 9h15" />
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
function ProcessIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <path d="M9 12h6M9 16h4" />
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
function DocumentIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  );
}
function ContactsIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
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
function RoomIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18M9 21V9" />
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
      <path d="m16 16 6-6M8 8l6-6M9 7l8 8M21 11l-8-8" />
    </svg>
  );
}
function PaletteIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" stroke="none" />
      <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" stroke="none" />
      <circle cx="8.5" cy="7" r=".5" fill="currentColor" stroke="none" />
      <circle cx="6.5" cy="12" r=".5" fill="currentColor" stroke="none" />
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
    </svg>
  );
}
function NewProcessIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <path d="M12 12v4M10 14h4" />
    </svg>
  );
}
function NewEventIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="4.5" y="5.25" width="15" height="15.75" rx="2.25" />
      <path d="M7.5 3v3M16.5 3v3M4.5 9h15M12 12v4M10 14h4" />
    </svg>
  );
}
function NewClientIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M19 8v6M22 11h-6" />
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
function XIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}
function ChevronUpIcon({ className = "h-4 w-4" }: NavIconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 15l-6-6-6 6" />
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

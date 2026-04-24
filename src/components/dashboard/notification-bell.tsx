"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useCallback } from "react";
import {
  listNotifications,
  countUnreadNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  type NotificationItem,
} from "@/app/actions/notifications";

const POLL_INTERVAL_MS = 60_000;

function timeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (seconds < 60) return "agora";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `há ${days} d`;
  const weeks = Math.floor(days / 7);
  if (weeks < 4) return `há ${weeks} sem`;
  const months = Math.floor(days / 30);
  if (months < 12) return `há ${months} mês${months > 1 ? "es" : ""}`;
  const years = Math.floor(days / 365);
  return `há ${years} ano${years > 1 ? "s" : ""}`;
}

function BellIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
    </svg>
  );
}

function AgendaIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 2v4M16 2v4M3.5 9h17M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />
    </svg>
  );
}

function TaskIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9 2 2 4-4" />
    </svg>
  );
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const refreshUnread = useCallback(async () => {
    try {
      const n = await countUnreadNotifications();
      setUnread(n);
    } catch {
      // silencioso — não atrapalha o header
    }
  }, []);

  const refreshList = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listNotifications();
      setItems(list);
      setUnread(list.filter((i) => !i.read).length);
    } catch {
      // silencioso
    } finally {
      setLoading(false);
    }
  }, []);

  // Polling do contador de não lidas a cada 60s
  useEffect(() => {
    refreshUnread();
    const id = setInterval(refreshUnread, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [refreshUnread]);

  // Carrega lista quando o dropdown abre
  useEffect(() => {
    if (open) refreshList();
  }, [open, refreshList]);

  // Fechar ao clicar fora ou apertar Esc
  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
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

  async function handleItemClick(item: NotificationItem) {
    if (!item.read) {
      // Atualização otimista
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, read: true } : i)));
      setUnread((prev) => Math.max(0, prev - 1));
      try {
        await markNotificationRead(item.id);
      } catch {
        // se falhar, o próximo polling reconcilia
      }
    }
    setOpen(false);
  }

  async function handleMarkAll() {
    if (unread === 0) return;
    setItems((prev) => prev.map((i) => ({ ...i, read: true })));
    setUnread(0);
    try {
      await markAllNotificationsRead();
    } catch {
      // se falhar, o próximo polling reconcilia
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Notificações"
        aria-label={`Notificações${unread > 0 ? ` (${unread} não lidas)` : ""}`}
        className="relative inline-flex items-center justify-center rounded-lg p-1.5 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
      >
        <BellIcon className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-[color:var(--bell-ring,transparent)]">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notificações"
          className="absolute right-0 top-full z-50 mt-2 w-[20rem] max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl bg-white text-slate-800 shadow-2xl ring-1 ring-slate-200"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
            <p className="text-sm font-semibold text-slate-900">Notificações</p>
            <button
              type="button"
              onClick={handleMarkAll}
              disabled={unread === 0}
              className="text-[11px] font-medium text-brand transition-colors hover:underline disabled:cursor-not-allowed disabled:text-slate-300 disabled:no-underline"
            >
              Marcar todas como lidas
            </button>
          </div>

          {loading && items.length === 0 ? (
            <div className="flex items-center justify-center py-10 text-xs text-slate-400">
              Carregando…
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
              <BellIcon className="h-8 w-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-500">Nenhuma notificação</p>
              <p className="text-xs text-slate-400">Você verá novidades de agenda e tarefas aqui.</p>
            </div>
          ) : (
            <ul className="max-h-[24rem] divide-y divide-slate-100 overflow-y-auto">
              {items.map((item) => {
                const Icon = item.type === "AGENDA" ? AgendaIcon : TaskIcon;
                const inner = (
                  <div className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-slate-50">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        item.type === "AGENDA"
                          ? "bg-amber-50 text-amber-600"
                          : "bg-emerald-50 text-emerald-600"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{item.title}</p>
                      <p className="truncate text-xs text-slate-500">{item.message}</p>
                      <p className="mt-0.5 text-[10px] uppercase tracking-wide text-slate-400">
                        {timeAgo(item.createdAt)}
                      </p>
                    </div>
                    {!item.read && (
                      <span className="mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="Não lida" />
                    )}
                  </div>
                );
                const className = !item.read ? "bg-brand-50/40" : "";
                return (
                  <li key={item.id} className={className}>
                    {item.link ? (
                      <Link href={item.link} onClick={() => handleItemClick(item)} className="block">
                        {inner}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleItemClick(item)}
                        className="block w-full text-left"
                      >
                        {inner}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

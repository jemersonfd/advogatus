"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useCallback } from "react";
import {
  listNotifications,
  countUnreadNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  type NotificationItem,
} from "@/app/actions/notifications";
import { respondEventInvite } from "@/app/actions/event-invite";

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

function InviteIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5m-9-6h.008v.008H12v-.008ZM12 15h.008v.008H12V15Zm0 2.25h.008v.008H12v-.008ZM9.75 15h.008v.008H9.75V15Zm0 2.25h.008v.008H9.75v-.008ZM7.5 15h.008v.008H7.5V15Zm0 2.25h.008v.008H7.5v-.008Zm6.75-4.5h.008v.008h-.008v-.008Zm0 2.25h.008v.008h-.008V15Zm0 2.25h.008v.008h-.008v-.008Zm2.25-4.5h.008v.008H16.5v-.008Zm0 2.25h.008v.008H16.5V15Z" />
    </svg>
  );
}

export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);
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

  // Atualiza badge quando outra parte do app sinaliza nova notificação.
  // refreshUnread vem de useCallback(fn, []) — referência estável, deps=[] correto.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    function onRefresh() { void refreshUnread(); }
    window.addEventListener("notifications:refresh", onRefresh);
    return () => window.removeEventListener("notifications:refresh", onRefresh);
  }, []);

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

  async function handleItemClick(item: NotificationItem, e: React.MouseEvent) {
    if (item.type === "EVENT_INVITE") return; // handled by buttons
    if (item.link) e.preventDefault();
    setOpen(false);

    if (!item.read) {
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, read: true } : i)));
      setUnread((prev) => Math.max(0, prev - 1));
      try {
        await markNotificationRead(item.id);
      } catch {
        // se falhar, o próximo polling reconcilia
      }
    }

    if (item.link) router.push(item.link);
  }

  async function handleInviteRespond(item: NotificationItem, status: "ACCEPTED" | "REJECTED") {
    if (!item.inviteId || respondingId) return;
    setRespondingId(item.id);
    try {
      await respondEventInvite(item.inviteId, status);
      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id ? { ...i, read: true } : i
        )
      );
      setUnread((prev) => Math.max(0, prev - 1));
      await refreshList();
    } catch {
      // se falhar, o usuário pode tentar novamente
    } finally {
      setRespondingId(null);
    }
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
          className="absolute right-0 top-full z-50 mt-2 w-[22rem] max-w-[calc(100vw-1rem)] overflow-hidden rounded-xl bg-white text-slate-800 shadow-2xl ring-1 ring-slate-200"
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
            <ul className="max-h-[28rem] divide-y divide-slate-100 overflow-y-auto">
              {items.map((item) => {
                const isInvite = item.type === "EVENT_INVITE";
                const isPendingInvite = isInvite && !item.read;
                const isAgenda = item.type === "AGENDA" || item.type === "AGENDA_REMINDER";
                const Icon = isInvite ? InviteIcon : isAgenda ? AgendaIcon : TaskIcon;
                const iconBg = isInvite
                  ? "bg-blue-50 text-blue-600"
                  : isAgenda
                  ? "bg-amber-50 text-amber-600"
                  : "bg-emerald-50 text-emerald-600";

                return (
                  <li key={item.id} className={!item.read ? "bg-brand-50/40" : ""}>
                    {isInvite ? (
                      <div className="px-4 py-3">
                        <div className="flex items-start gap-3">
                          <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${iconBg}`}>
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
                        {isPendingInvite && item.inviteId && (
                          <div className="mt-2.5 flex gap-2 pl-11">
                            <button
                              type="button"
                              disabled={respondingId === item.id}
                              onClick={() => handleInviteRespond(item, "ACCEPTED")}
                              className="flex-1 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                            >
                              ✓ Confirmar
                            </button>
                            <button
                              type="button"
                              disabled={respondingId === item.id}
                              onClick={() => handleInviteRespond(item, "REJECTED")}
                              className="flex-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-60"
                            >
                              ✕ Recusar
                            </button>
                          </div>
                        )}
                        {isInvite && item.read && (
                          <p className="mt-1.5 pl-11 text-[11px] text-slate-400">Respondido</p>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => handleItemClick(item, e)}
                        className="block w-full text-left"
                      >
                        <div className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-slate-50">
                          <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${iconBg}`}>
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

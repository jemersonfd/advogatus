"use client";

import { useState, useMemo } from "react";

type EventEntry = {
  id: string;
  title: string;
  description: string | null;
  startAt: string;
  endAt: string;
  meetingLink: string | null;
  roomName: string | null;
  organizerName: string;
  inviteStatus: string;
};

const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

const WEEKDAY_NAMES = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

function formatDateLabel(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    timeZone: "America/Sao_Paulo",
  });
}

function dayKey(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("pt-BR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

function monthKey(iso: string) {
  const d = new Date(iso);
  const year = d.toLocaleDateString("pt-BR", { year: "numeric", timeZone: "America/Sao_Paulo" });
  const month = d.getMonth(); // approximation — fine for grouping
  return `${year}-${String(d.getMonth()).padStart(2, "0")}:${MONTH_NAMES[month]} de ${year}`;
}

function statusBadge(status: string) {
  if (status === "ACCEPTED")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Confirmado
      </span>
    );
  if (status === "REJECTED")
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300">
        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
        Recusado
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
      Pendente
    </span>
  );
}

function EventCard({ event, isPast }: { event: EventEntry; isPast: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className={`rounded-xl border p-4 transition ${
        isPast
          ? "border-slate-100 bg-slate-50/50 dark:border-zinc-800 dark:bg-zinc-900/50"
          : "border-slate-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-900"
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Time column */}
        <div className="flex w-20 shrink-0 flex-col items-center rounded-lg bg-brand/5 px-2 py-2 text-center dark:bg-brand-500/10">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-brand dark:text-brand-300">
            {formatDateLabel(event.startAt)}
          </span>
          <span className="mt-1 text-xs font-bold text-slate-800 dark:text-zinc-100">
            {formatTime(event.startAt)}
          </span>
          <span className="text-[9px] text-slate-400">até {formatTime(event.endAt)}</span>
        </div>

        {/* Content */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`text-sm font-semibold ${isPast ? "text-slate-500 dark:text-zinc-400" : "text-slate-900 dark:text-white"}`}>
              {event.title}
            </p>
            {statusBadge(event.inviteStatus)}
          </div>

          <p className="mt-0.5 text-xs text-slate-400 dark:text-zinc-500">
            Organizado por {event.organizerName}
          </p>

          {(event.description || event.meetingLink || event.roomName) && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="mt-1.5 text-[11px] text-brand hover:underline dark:text-brand-300"
            >
              {open ? "Ocultar detalhes ↑" : "Ver detalhes ↓"}
            </button>
          )}

          {open && (
            <div className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-zinc-400">
              {event.description && <p>{event.description}</p>}
              {event.roomName && (
                <p className="flex items-center gap-1">
                  <svg className="h-3.5 w-3.5 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21" />
                  </svg>
                  Sala: {event.roomName}
                </p>
              )}
              {event.meetingLink && (
                <a
                  href={event.meetingLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-brand hover:underline dark:text-brand-300"
                >
                  <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244" />
                  </svg>
                  Entrar na reunião online ↗
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MonthGrid({
  year,
  month,
  eventDays,
}: {
  year: number;
  month: number;
  eventDays: Set<string>;
}) {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <p className="mb-3 text-sm font-semibold text-slate-700 dark:text-zinc-200">
        {MONTH_NAMES[month]} {year}
      </p>
      <div className="grid grid-cols-7 gap-px">
        {WEEKDAY_NAMES.map((w) => (
          <div key={w} className="py-1 text-center text-[9px] font-semibold uppercase tracking-wide text-slate-400">
            {w}
          </div>
        ))}
        {cells.map((d, i) => {
          if (!d) return <div key={`empty-${i}`} />;
          const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
          const hasEvent = eventDays.has(key);
          const isToday = key === todayKey;
          return (
            <div
              key={key}
              className={`flex flex-col items-center justify-start rounded-lg py-1 ${
                isToday ? "bg-brand/10 dark:bg-brand-500/15" : ""
              }`}
            >
              <span className={`text-[11px] font-medium ${isToday ? "text-brand dark:text-brand-300" : "text-slate-700 dark:text-zinc-300"}`}>
                {d}
              </span>
              {hasEvent && (
                <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-brand dark:bg-brand-400" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AgendaView({ events }: { events: EventEntry[] }) {
  const [view, setView] = useState<"list" | "month">("list");
  const [showPast, setShowPast] = useState(false);

  const now = new Date();

  const upcoming = useMemo(
    () => events.filter((e) => new Date(e.endAt) >= now),
    [events]
  );
  const past = useMemo(
    () => events.filter((e) => new Date(e.endAt) < now).reverse(),
    [events]
  );

  // Group upcoming by day for list view
  const groupedByDay = useMemo(() => {
    const map = new Map<string, EventEntry[]>();
    for (const e of upcoming) {
      const k = dayKey(e.startAt);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(e);
    }
    return [...map.entries()];
  }, [upcoming]);

  // Month data for month view
  const months = useMemo(() => {
    const m = new Map<string, { year: number; month: number; days: Set<string> }>();
    for (const e of events) {
      const d = new Date(e.startAt);
      const y = d.getFullYear();
      const mo = d.getMonth();
      const key = `${y}-${mo}`;
      if (!m.has(key)) m.set(key, { year: y, month: mo, days: new Set() });
      const dayStr = `${y}-${String(mo + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      m.get(key)!.days.add(dayStr);
    }
    return [...m.values()].sort((a, b) => a.year - b.year || a.month - b.month);
  }, [events]);

  return (
    <div className="space-y-4">
      {/* View switcher */}
      <div className="flex items-center justify-between">
        <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-zinc-700 dark:bg-zinc-800/50">
          {(["list", "month"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
                view === v
                  ? "bg-white text-slate-900 shadow-sm dark:bg-zinc-900 dark:text-white"
                  : "text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              {v === "list" ? "Lista" : "Mês"}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-400 dark:text-zinc-500">
          {upcoming.length} próximo{upcoming.length !== 1 ? "s" : ""}
        </p>
      </div>

      {/* LIST VIEW */}
      {view === "list" && (
        <div className="space-y-6">
          {groupedByDay.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white py-12 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-sm text-slate-400 dark:text-zinc-500">Nenhum compromisso agendado</p>
            </div>
          )}

          {groupedByDay.map(([dk, dayEvents]) => (
            <div key={dk}>
              <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-slate-400 dark:text-zinc-500">
                {formatDateLabel(dayEvents[0].startAt)}
              </p>
              <div className="space-y-2">
                {dayEvents.map((e) => (
                  <EventCard key={e.id} event={e} isPast={false} />
                ))}
              </div>
            </div>
          ))}

          {/* Past events */}
          {past.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowPast((v) => !v)}
                className="flex items-center gap-2 text-xs text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300"
              >
                <svg className={`h-3.5 w-3.5 transition-transform ${showPast ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
                {showPast ? "Ocultar" : "Mostrar"} {past.length} compromisso{past.length !== 1 ? "s" : ""} anterior{past.length !== 1 ? "es" : ""}
              </button>

              {showPast && (
                <div className="mt-3 space-y-2">
                  {past.map((e) => (
                    <EventCard key={e.id} event={e} isPast={true} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* MONTH VIEW */}
      {view === "month" && (
        <div className="space-y-4">
          {months.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white py-12 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-sm text-slate-400 dark:text-zinc-500">Nenhum compromisso registrado</p>
            </div>
          ) : (
            months.map((m) => (
              <MonthGrid key={`${m.year}-${m.month}`} year={m.year} month={m.month} eventDays={m.days} />
            ))
          )}
        </div>
      )}
    </div>
  );
}

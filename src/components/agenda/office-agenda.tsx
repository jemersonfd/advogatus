"use client";

import { createAgendaEvent, createAgendaBlock, deleteAgendaBlock, deleteAgendaEvent, moveAgendaEvent, updateAgendaEvent, openAgendaBlockDay } from "@/app/actions/agenda";
import { respondEventInvite } from "@/app/actions/event-invite";
import {
  agendaChipClasses,
  agendaEventCardClasses,
  agendaEventMetaClasses,
  agendaEventTimeClasses,
  agendaEventTitleClasses,
  agendaMonthCellButtonClasses,
  agendaMonthCellTimeClasses,
} from "@/lib/agenda-user-colors";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

type DragPreview = {
  columnKey: string;
  startTopPx: number;
  endTopPx: number;
  startLabel: string;
};

type Member = { id: string; name: string; agendaColor?: string | null };
type Room = { id: string; name: string };

type InviteEntry = {
  id: string;
  userId: string | null;
  email: string | null;
  name: string | null;
  status: string;
};

type EventItem = {
  id: string;
  title: string;
  description: string | null;
  startAt: string;
  endAt: string;
  createdById: string;
  userName: string;
  /** Tom do advogado na agenda (`User.agendaColor`). */
  userColorKey: string | null;
  meetingLink: string | null;
  roomId: string | null;
  roomName: string | null;
  invites: InviteEntry[];
  /** Alarme por evento em minutos (15/30/45/60). Null = usar preferência global do usuário. */
  reminderMinutes: number | null;
};

type AgendaBlockItem = {
  id: string;
  /** ISO string da data de início (inclusiva) */
  startDate: string;
  /** ISO string da data de fim (inclusiva) */
  endDate: string;
  label: string | null;
};

export function OfficeAgenda({
  companyId,
  currentUserId,
  canDeleteAny = false,
  members,
  clients = [],
  rooms,
  events,
  blocks = [],
  canManageBlocks = false,
  readOnly = false,
  defaultLeadMinutes = null,
}: {
  companyId: string;
  currentUserId: string;
  canDeleteAny?: boolean;
  members: Member[];
  clients?: Member[];
  rooms: Room[];
  events: EventItem[];
  blocks?: AgendaBlockItem[];
  canManageBlocks?: boolean;
  readOnly?: boolean;
  /** Minutos de antecedência padrão do perfil do usuário (usado no formulário de novo evento). */
  defaultLeadMinutes?: number | null;
}) {
  const [view, setView] = useState<"day" | "week" | "month">("week");
  const [anchorDate, setAnchorDate] = useState(new Date());
  const [openCreate, setOpenCreate] = useState(false);
  const [openBlock, setOpenBlock] = useState(false);
  const [blockError, setBlockError] = useState<string | null>(null);
  const [blockDefaultDate, setBlockDefaultDate] = useState<string | null>(null);
  const [confirmOpenDay, setConfirmOpenDay] = useState<{ blockId: string; dayKey: string } | null>(null);
  const [editing, setEditing] = useState<EventItem | null>(null);
  const [deleting, setDeleting] = useState<EventItem | null>(null);
  const [selectedMonthDay, setSelectedMonthDay] = useState<Date | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [createSlot, setCreateSlot] = useState<{ startIso: string; endIso: string } | null>(null);
  const [filterUserId, setFilterUserId] = useState<string | null>(currentUserId);
  const [closeMenuDayKey, setCloseMenuDayKey] = useState<string | null>(null);
  const router = useRouter();

  /** Semana não é oferecida no mobile (alinhado a max-width 767px da grade). */
  useLayoutEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const apply = () => {
      if (mq.matches) setView((v) => (v === "week" ? "day" : v));
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const weekStart = useMemo(() => startOfWeek(anchorDate), [anchorDate]);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }).map((_, i) => addDays(weekStart, i)),
    [weekStart]
  );
  const monthDays = useMemo(() => monthGridDays(anchorDate), [anchorDate]);
  const dayRef = useMemo(() => startOfDay(anchorDate), [anchorDate]);
  const dayKey = keyDay(dayRef);

  const filteredEvents = useMemo(() => {
    if (!filterUserId) return events;
    return events.filter(
      (e) =>
        e.createdById === filterUserId ||
        e.invites.some((inv) => inv.userId === filterUserId)
    );
  }, [events, filterUserId]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, EventItem[]>();
    const allDays = view === "month" ? monthDays : view === "day" ? [dayRef] : weekDays;
    for (const day of allDays) map.set(keyDay(day), []);
    for (const e of filteredEvents) {
      const startDay = dayBRTStart(new Date(e.startAt));
      const endMs = new Date(e.endAt).getTime();
      let cursor = startDay;
      while (cursor < endMs) {
        const d = new Date(cursor);
        const key = keyDay(d);
        if (map.has(key)) map.get(key)!.push(e);
        cursor += 86_400_000;
      }
    }
    for (const [, list] of map) {
      list.sort((a, b) => +new Date(a.startAt) - +new Date(b.startAt));
    }
    return map;
  }, [weekDays, monthDays, dayRef, filteredEvents, view]);

  async function handleMoveEvent(id: string, startIso: string, endIso: string) {
    setMoveError(null);
    const fd = new FormData();
    fd.set("id", id);
    fd.set("startAt", startIso);
    fd.set("endAt", endIso);
    try {
      await moveAgendaEvent(fd);
      router.refresh();
    } catch (e) {
      setMoveError(e instanceof Error ? e.message : "Não foi possível mover o compromisso");
    }
  }

  useEffect(() => {
    if (closeMenuDayKey === null) return;
    function handler(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      // Mantém aberto se o clique foi dentro de qualquer elemento marcado como
      // parte do menu "Fechar período" (botão kebab ou itens do menu).
      if (target && target.closest("[data-agenda-close-menu]")) return;
      setCloseMenuDayKey(null);
    }
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, [closeMenuDayKey]);

  async function createBlockingEvent(dayKey: string, period: "day" | "morning" | "afternoon") {
    setCloseMenuDayKey(null);
    try {
      if (period === "day") {
        const fd = new FormData();
        fd.set("startDate", dayKey);
        fd.set("endDate", dayKey);
        fd.set("label", "Fechado");
        const result = await createAgendaBlock(fd);
        if (result?.error) setMoveError(result.error);
        else router.refresh();
      } else {
        const range = blockingPeriodRange(dayKey, period);
        const title = period === "morning" ? "Fechado (manhã)" : "Fechado (tarde)";
        const fd = new FormData();
        fd.set("title", title);
        fd.set("startAt", range.startIso);
        fd.set("endAt", range.endIso);
        fd.set("companyId", companyId);
        await createAgendaEvent(fd);
        router.refresh();
      }
    } catch (e) {
      setMoveError(e instanceof Error ? e.message : "Não foi possível bloquear o período");
    }
  }

  async function handleOpenDay(blockId: string, dayKey: string) {
    const fd = new FormData();
    fd.set("id", blockId);
    fd.set("dayKey", dayKey);
    const result = await openAgendaBlockDay(fd);
    if (result?.error) setMoveError(result.error);
    else router.refresh();
    setConfirmOpenDay(null);
  }

  /** Retorna o bloco que cobre o dia (dayKey = YYYY-MM-DD), ou null. */
  function blockForDay(dayKey: string): AgendaBlockItem | null {
    return (
      blocks.find((b) => {
        const s = b.startDate.slice(0, 10);
        const e = b.endDate.slice(0, 10);
        return s <= dayKey && dayKey <= e;
      }) ?? null
    );
  }

  return (
    <section className="relative overflow-x-clip rounded-2xl border border-slate-200 bg-white pb-20 md:pb-0 dark:border-zinc-800 dark:bg-zinc-900">
      <header className="border-b border-slate-100 dark:border-zinc-800">
        {/* Título + botão novo compromisso (desktop) */}
        <div className="flex items-center justify-between px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Agenda compartilhada</h2>
            <p className="mt-0.5 text-sm text-slate-400">Compromissos de todos os colaboradores</p>
          </div>
          {!readOnly && (
            <div className="hidden items-center gap-2 md:flex">
              <button
                type="button"
                onClick={() => { setCreateSlot(defaultNewEventRangeForToday()); setOpenCreate(true); }}
                className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                Novo compromisso
              </button>
            </div>
          )}
        </div>

        {/* Barra de navegação */}
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 md:px-6 dark:border-zinc-800">
          {/* Prev / Hoje / Next + label */}
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (view === "day") setAnchorDate(addDays(anchorDate, -1));
                else if (view === "week") setAnchorDate(addDays(anchorDate, -7));
                else setAnchorDate(addMonths(anchorDate, -1));
              }}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
              title="Anterior"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => setAnchorDate(new Date())}
              title="Ir para hoje"
              className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold capitalize text-slate-700 transition hover:bg-slate-50 dark:border-zinc-600 dark:text-zinc-200 dark:hover:bg-zinc-800 sm:text-sm"
            >
              <span className="grid">
                <span aria-hidden="true" className="invisible col-start-1 row-start-1 whitespace-nowrap">
                  {longestAgendaPeriodLabel(view)}
                </span>
                <span className="col-start-1 row-start-1 truncate text-center">
                  {formatAgendaPeriodLabel(view, anchorDate, dayRef, weekDays)}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (view === "day") setAnchorDate(addDays(anchorDate, 1));
                else if (view === "week") setAnchorDate(addDays(anchorDate, 7));
                else setAnchorDate(addMonths(anchorDate, 1));
              }}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
              title="Próximo"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          </div>

          {/* Seletor de granularidade */}
          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1 gap-0.5 dark:border-zinc-700 dark:bg-zinc-800/50">
            <button
              type="button"
              onClick={() => setView("day")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                view === "day"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-zinc-700 dark:text-white"
                  : "text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              Dia
            </button>
            <button
              type="button"
              onClick={() => setView("week")}
              className={`hidden rounded-lg px-3 py-1.5 text-xs font-semibold transition md:block ${
                view === "week"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-zinc-700 dark:text-white"
                  : "text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              Semana
            </button>
            <button
              type="button"
              onClick={() => setView("month")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                view === "month"
                  ? "bg-white text-slate-900 shadow-sm dark:bg-zinc-700 dark:text-white"
                  : "text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              Mês
            </button>
          </div>
        </div>

        {/* Member filter bar */}
        {!readOnly && members.length > 1 && (
          <div className="flex flex-wrap gap-2 border-t border-slate-100 px-4 py-3 sm:px-6 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setFilterUserId(null)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                filterUserId === null
                  ? "bg-brand text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
              }`}
            >
              Todos
            </button>
            {members.map((m) => {
              const initial = m.name.trim().charAt(0).toUpperCase();
              const isActive = filterUserId === m.id;
              const cls = agendaChipClasses(m.agendaColor, isActive);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setFilterUserId(isActive ? null : m.id)}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${cls.chip}`}
                >
                  <span className={`flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold ${cls.dot}`}>
                    {initial}
                  </span>
                  {m.name.split(" ")[0]}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Botão flutuante mobile */}
      {!readOnly && (
        <button
          type="button"
          onClick={() => { setCreateSlot(defaultNewEventRangeForToday()); setOpenCreate(true); }}
          className="fixed bottom-6 right-4 z-40 flex items-center gap-2 rounded-full bg-brand px-4 py-3 text-sm font-semibold text-white shadow-lg md:hidden"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Novo
        </button>
      )}

      {moveError && (
        <p className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
          {moveError}
        </p>
      )}

      {view === "week" && (
        <TimeGrid
          days={weekDays}
          events={filteredEvents}
          eventsByDay={eventsByDay}
          onMoveEvent={readOnly ? async () => {} : handleMoveEvent}
          onSelectEvent={readOnly ? () => {} : setEditing}
          onSlotClick={readOnly ? () => {} : (startIso, endIso) => {
            setCreateSlot({ startIso, endIso });
            setOpenCreate(true);
          }}
          storageKey="agenda:collapsedBefore:week"
          openCloseMenuDayKey={closeMenuDayKey}
          onToggleCloseMenu={(key) => setCloseMenuDayKey((cur) => (cur === key ? null : key))}
          onBlockPeriod={createBlockingEvent}
          blockForDay={blockForDay}
          canManageBlocks={readOnly ? false : canManageBlocks}
          onDeleteBlock={(id, dayKey) => setConfirmOpenDay({ blockId: id, dayKey })}
          onOpenBlockPeriod={(dayKey) => {
            setBlockDefaultDate(dayKey);
            setBlockError(null);
            setOpenBlock(true);
          }}
        />
      )}

      {view === "day" && (
        <TimeGrid
          days={[dayRef]}
          events={filteredEvents}
          eventsByDay={eventsByDay}
          onMoveEvent={readOnly ? async () => {} : handleMoveEvent}
          onSelectEvent={readOnly ? () => {} : setEditing}
          onSlotClick={readOnly ? () => {} : (startIso, endIso) => {
            setCreateSlot({ startIso, endIso });
            setOpenCreate(true);
          }}
          storageKey="agenda:collapsedBefore:day"
          openCloseMenuDayKey={closeMenuDayKey}
          onToggleCloseMenu={(key) => setCloseMenuDayKey((cur) => (cur === key ? null : key))}
          onBlockPeriod={createBlockingEvent}
          blockForDay={blockForDay}
          canManageBlocks={readOnly ? false : canManageBlocks}
          onDeleteBlock={(id, dayKey) => setConfirmOpenDay({ blockId: id, dayKey })}
          onOpenBlockPeriod={(dayKey) => {
            setBlockDefaultDate(dayKey);
            setBlockError(null);
            setOpenBlock(true);
          }}
        />
      )}

      {view === "month" && (
        <div className="overflow-x-auto [-webkit-overflow-scrolling:touch] md:overflow-visible">
          <div className="min-w-[min(100%,320px)] md:min-w-0">
            <div className="grid grid-cols-7 gap-px bg-slate-200 dark:bg-zinc-800">
              {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((wd) => (
                <div key={wd} className="bg-brand-50 py-1 text-center text-[9px] font-medium uppercase tracking-wide text-slate-500 dark:bg-zinc-800 dark:text-zinc-400 md:text-[10px]">
                  {wd}
                </div>
              ))}
              {monthDays.map((day) => {
                const key = keyDay(day);
                const dayEvents = eventsByDay.get(key) ?? [];
                const isCurrentMonth = day.getMonth() === anchorDate.getMonth();
                const blockItem = blockForDay(key);
                return (
                  <div
                    key={key}
                    className={`flex min-h-[76px] min-w-0 flex-col p-1 md:min-h-[150px] md:p-2 ${
                      blockItem
                        ? "bg-red-50 dark:bg-red-950/30"
                        : "bg-white dark:bg-zinc-900"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-0.5">
                      <button
                        type="button"
                        onClick={() => setSelectedMonthDay(day)}
                        className={`text-[10px] font-medium leading-none hover:underline md:text-xs ${
                          isCurrentMonth ? "text-slate-700 dark:text-zinc-200" : "text-slate-400"
                        }`}
                      >
                        {day.getDate()}
                      </button>
                      {blockItem && canManageBlocks && (
                        <button
                          type="button"
                          onClick={() => setConfirmOpenDay({ blockId: blockItem.id, dayKey: key })}
                          title="Abrir este dia"
                          className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-red-400 hover:bg-red-200 hover:text-red-700 dark:hover:bg-red-800 dark:hover:text-red-300"
                        >
                          <svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round">
                            <path d="M18 6L6 18M6 6l12 12" />
                          </svg>
                        </button>
                      )}
                    </div>
                    {blockItem && (
                      <span className="mt-0.5 truncate rounded bg-red-200/80 px-1 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-red-700 dark:bg-red-900/60 dark:text-red-300 md:text-[9px]">
                        {blockItem.label ?? "Fechado"}
                      </span>
                    )}
                    <div className="mt-0.5 flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden md:mt-1 md:space-y-1">
                      {dayEvents.slice(0, 2).map((e) => (
                        <button
                          key={e.id}
                          type="button"
                          onClick={readOnly ? undefined : () => setEditing(e)}
                          className={`flex w-full min-w-0 flex-col gap-0 rounded px-0.5 py-0.5 text-left text-[9px] leading-tight md:px-1.5 md:py-1 md:text-xs ${agendaMonthCellButtonClasses(e.userColorKey)}${readOnly ? " cursor-default" : ""}`}
                          title={`${e.title} (${formatTime(e.startAt)})`}
                        >
                          <span className={`shrink-0 text-[9px] font-medium md:text-[10px] ${agendaMonthCellTimeClasses(e.userColorKey)}`}>
                            {formatTime(e.startAt)} – {formatTime(e.endAt)}
                          </span>
                          <span className="min-w-0 truncate text-[9px] font-semibold md:text-[10px]">
                            {e.title}
                          </span>
                          <span className="truncate text-[9px] opacity-80 md:text-[10px]">
                            {e.userName}
                          </span>
                        </button>
                      ))}
                      {dayEvents.length > 2 && (
                        <p className="text-[9px] text-slate-500 dark:text-zinc-400 md:text-xs">
                          +{dayEvents.length - 2}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <AppModal
        open={openCreate}
        onClose={() => {
          setOpenCreate(false);
          setCreateSlot(null);
        }}
        title="Novo compromisso"
      >
        <EventForm
          key={createSlot ? `${createSlot.startIso}-${createSlot.endIso}` : "create-new"}
          companyId={companyId}
          currentUserId={currentUserId}
          members={members}
          clients={clients}
          rooms={rooms}
          submitLabel="Criar"
          action={createAgendaEvent}
          slotDefaults={createSlot ?? undefined}
          defaultLeadMinutes={defaultLeadMinutes}
          onSubmitted={() => {
            setOpenCreate(false);
            setCreateSlot(null);
          }}
        />
      </AppModal>

      <AppModal open={!!editing} onClose={() => setEditing(null)} title="Editar compromisso">
        {editing && (
          <EventForm
            companyId={companyId}
            currentUserId={currentUserId}
            members={members}
            clients={clients}
            rooms={rooms}
            submitLabel="Salvar"
            action={updateAgendaEvent}
            initial={editing}
            onSubmitted={() => setEditing(null)}
            onDelete={
              canDeleteAny || editing.createdById === currentUserId
                ? () => {
                    setDeleting(editing);
                    setEditing(null);
                  }
                : undefined
            }
          />
        )}
      </AppModal>

      <AppModal
        open={!!selectedMonthDay}
        onClose={() => setSelectedMonthDay(null)}
        title={
          selectedMonthDay
            ? (() => {
                const [y, mo, dd] = keyDay(selectedMonthDay).split('-').map(Number);
                return new Date(y, mo - 1, dd).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
              })()
            : ""
        }
      >
        {selectedMonthDay && (() => {
          const key = keyDay(selectedMonthDay);
          const dayEvts = events
            .filter((e) => keyDay(new Date(e.startAt)) === key)
            .sort((a, b) => +new Date(a.startAt) - +new Date(b.startAt));
          return (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  {dayEvts.length === 0
                    ? "Nenhum compromisso neste dia"
                    : `${dayEvts.length} compromisso${dayEvts.length > 1 ? "s" : ""}`}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const d = selectedMonthDay!;
                    const dk = d.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
                    const start = new Date(`${dk}T09:00:00-03:00`);
                    const end = new Date(`${dk}T10:00:00-03:00`);
                    setSelectedMonthDay(null);
                    setCreateSlot({ startIso: start.toISOString(), endIso: end.toISOString() });
                    setOpenCreate(true);
                  }}
                  className="rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white dark:bg-white dark:text-zinc-900"
                >
                  + Novo compromisso
                </button>
              </div>
              {dayEvts.length > 0 && (
                <ul className="flex flex-col divide-y divide-slate-100 dark:divide-zinc-800">
                  {dayEvts.map((e) => (
                    <li key={e.id}>
                      <button
                        type="button"
                        onClick={() => { setSelectedMonthDay(null); setEditing(e); }}
                        className="flex w-full items-start gap-3 rounded-lg px-2 py-3 text-left hover:bg-brand-50 dark:hover:bg-zinc-800/60"
                      >
                        <div className="flex flex-col items-center gap-0.5 pt-0.5">
                          <span className={`text-[10px] font-semibold ${agendaEventTimeClasses(e.userColorKey)}`}>
                            {formatTime(e.startAt)}
                          </span>
                          <span className="text-[9px] text-slate-400 dark:text-zinc-500">–</span>
                          <span className={`text-[10px] font-semibold ${agendaEventTimeClasses(e.userColorKey)}`}>
                            {formatTime(e.endAt)}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className={`truncate text-sm font-semibold ${agendaEventTitleClasses(e.userColorKey)}`}>
                            {e.title}
                          </p>
                          <p className={`truncate text-xs ${agendaEventMetaClasses(e.userColorKey)}`}>
                            {e.userName}
                          </p>
                          {e.description && (
                            <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-zinc-400">
                              {e.description}
                            </p>
                          )}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })()}
      </AppModal>

      <ConfirmDeleteModal
        open={!!deleting}
        description={deleting ? `Deseja excluir "${deleting.title}"?` : ""}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          const fd = new FormData();
          fd.set("id", deleting.id);
          void deleteAgendaEvent(fd);
          setDeleting(null);
        }}
      />

      <ConfirmDeleteModal
        open={!!confirmOpenDay}
        description={
          confirmOpenDay
            ? `Deseja abrir o dia ${confirmOpenDay.dayKey.split("-").reverse().join("/")}?`
            : ""
        }
        confirmLabel="Abrir dia"
        onCancel={() => setConfirmOpenDay(null)}
        onConfirm={() => {
          if (!confirmOpenDay) return;
          void handleOpenDay(confirmOpenDay.blockId, confirmOpenDay.dayKey);
        }}
      />

      <AppModal open={openBlock} onClose={() => { setOpenBlock(false); setBlockDefaultDate(null); }} title="Fechar período">
        <BlockPeriodForm
          defaultStart={blockDefaultDate}
          error={blockError}
          onSubmit={async (startDate, endDate, label) => {
            setBlockError(null);
            const fd = new FormData();
            fd.set("startDate", startDate);
            fd.set("endDate", endDate);
            if (label) fd.set("label", label);
            const result = await createAgendaBlock(fd);
            if (result?.error) {
              setBlockError(result.error);
            } else {
              setOpenBlock(false);
              router.refresh();
            }
          }}
          onClose={() => setOpenBlock(false)}
        />
      </AppModal>
    </section>
  );
}

const PIXELS_PER_HOUR = 48;
/** Altura de 1h na grade em telas &lt; md (mais conteúdo visível). */
const PIXELS_PER_HOUR_MOBILE = 40;
const HOURS_COUNT = 24;
const GRID_HEIGHT_PX = PIXELS_PER_HOUR * HOURS_COUNT;

const SNAP_MINUTES = 15;
const SLOT_CLICK_DURATION_MIN = 30;
const DECK_STACK_PX = 8;

function snapMinutes(minutes: number, step: number) {
  return Math.round(minutes / step) * step;
}

function minutesToHHMM(totalMin: number) {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Converte a posição do **topo do card** na coluna em minutos (snap) e `topPx` na grade.
 * `pointerOffsetFromCardTop` = distância do mouse ao topo do card no `dragstart` (px).
 */
function snapPositionFromCardTopInColumn(
  clientY: number,
  columnEl: HTMLElement,
  pointerOffsetFromCardTop: number,
  pxPerHour = PIXELS_PER_HOUR
) {
  const rect = columnEl.getBoundingClientRect();
  const cardTopViewport = clientY - pointerOffsetFromCardTop;
  const y = Math.max(0, Math.min(rect.height, cardTopViewport - rect.top));
  const minutesRaw = (y / pxPerHour) * 60;
  const snapped = snapMinutes(minutesRaw, SNAP_MINUTES);
  const startMin = Math.max(0, Math.min(24 * 60 - SNAP_MINUTES, snapped));
  const startTopPx = (startMin / 60) * pxPerHour;
  return { startMin, startTopPx };
}

/** Duplo clique na grade: usa só a faixa da hora (ex.: qualquer Y entre 10h e 11h → 10:00–10:30). */
function startMinutesFromColumnYForHourSlot(
  clientY: number,
  columnEl: HTMLElement,
  pxPerHour = PIXELS_PER_HOUR
) {
  const rect = columnEl.getBoundingClientRect();
  const y = Math.max(0, Math.min(rect.height, clientY - rect.top));
  const hourIndex = Math.min(HOURS_COUNT - 1, Math.max(0, Math.floor(y / pxPerHour)));
  return hourIndex * 60;
}

function TimeGrid({
  days,
  events,
  eventsByDay,
  onMoveEvent,
  onSelectEvent,
  onSlotClick,
  storageKey,
  openCloseMenuDayKey,
  onToggleCloseMenu,
  onBlockPeriod,
  blockForDay,
  canManageBlocks = false,
  onDeleteBlock,
  onOpenBlockPeriod,
}: {
  days: Date[];
  events: EventItem[];
  eventsByDay: Map<string, EventItem[]>;
  onMoveEvent: (id: string, startIso: string, endIso: string) => void | Promise<void>;
  onSelectEvent: (e: EventItem) => void;
  onSlotClick: (startIso: string, endIso: string) => void;
  storageKey: string;
  openCloseMenuDayKey: string | null;
  onToggleCloseMenu: (dayKey: string) => void;
  onBlockPeriod: (dayKey: string, period: "day" | "morning" | "afternoon") => void | Promise<void>;
  blockForDay: (dayKey: string) => AgendaBlockItem | null;
  canManageBlocks?: boolean;
  onDeleteBlock: (id: string, dayKey: string) => void;
  onOpenBlockPeriod: (dayKey: string) => void;
}) {
  const hours = useMemo(() => Array.from({ length: HOURS_COUNT }, (_, h) => h), []);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
  const [dragPreview, setDragPreview] = useState<DragPreview | null>(null);
  const activeDragIdRef = useRef<string | null>(null);
  /** Distância do mouse ao topo do card no início do arrasto (referência = topo do card). */
  const dragPointerOffsetYRef = useRef(0);
  const [expandedDeckKey, setExpandedDeckKey] = useState<string | null>(null);
  /** Rotação do baralho (carrossel): deslocamento em relação à ordem por horário. */
  const [deckCarouselRotation, setDeckCarouselRotation] = useState<Record<string, number>>({});
  /** Hora da qual horas acima estão ocultas (0 = mostrar tudo). Persistido em localStorage por visão. */
  const [collapsedBefore, setCollapsedBefore] = useState(0);
  /** Marca quando a leitura inicial do localStorage já aconteceu — evita sobrescrever o valor salvo na primeira renderização. */
  const hasHydratedFromStorageRef = useRef(false);
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(storageKey);
      if (stored !== null) {
        const n = Number(stored);
        if (Number.isInteger(n) && n >= 0 && n < HOURS_COUNT) {
          setCollapsedBefore(n);
        }
      }
    } catch {
      // ignora erros de acesso ao localStorage (modo privado, quota, etc.)
    }
    hasHydratedFromStorageRef.current = true;
  }, [storageKey]);
  useEffect(() => {
    // Pula a primeira execução (montagem) para não gravar 0 sobre o valor previamente salvo
    // antes que o effect de leitura aplique o valor armazenado.
    if (!hasHydratedFromStorageRef.current) return;
    try {
      window.localStorage.setItem(storageKey, String(collapsedBefore));
    } catch {
      // ignora erros de escrita
    }
  }, [collapsedBefore, storageKey]);
  /** Hora sobre a qual o mouse está passando na coluna lateral. */
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  const [pixelsPerHour, setPixelsPerHour] = useState(PIXELS_PER_HOUR);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const apply = () => setPixelsPerHour(mq.matches ? PIXELS_PER_HOUR_MOBILE : PIXELS_PER_HOUR);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  /** Hora atual, atualizada a cada 60s — alimenta o "traço de agora" no estilo Google Calendar. */
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const [nowH, nowM] = now.toLocaleTimeString("sv-SE", { timeZone: "America/Sao_Paulo" }).split(":").map(Number);
  const nowMinutes = nowH * 60 + nowM;
  const nowTopPx = (nowMinutes / 60) * pixelsPerHour;

  const gridHeightPx = pixelsPerHour * HOURS_COUNT;
  const weekMinWidth = days.length > 1 ? "min-w-[720px]" : "";

  return (
    <div className="bg-white dark:bg-zinc-900">
      <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] md:overflow-x-visible">
        <div className={weekMinWidth || "min-w-0"}>
          <div className="sticky top-14 z-20 bg-white dark:bg-zinc-900">
          <div className="flex border-b border-slate-200 dark:border-zinc-800">
            <div className="w-11 shrink-0 border-r border-slate-200 bg-white md:w-14 dark:border-zinc-800 dark:bg-zinc-900" />
            <div
              className={`grid min-w-0 flex-1 gap-0 border-slate-200 dark:border-zinc-800 ${
                days.length === 1 ? "grid-cols-1" : "grid-cols-7"
              }`}
            >
              {days.map((day) => {
                const key = keyDay(day);
                const menuOpen = openCloseMenuDayKey === key;
                const today = new Date();
                const isToday =
                  day.getFullYear() === today.getFullYear() &&
                  day.getMonth() === today.getMonth() &&
                  day.getDate() === today.getDate();
                const blockItem = blockForDay(key);
                return (
                  <div
                    key={key}
                    className={`relative border-l border-slate-200 px-1 py-1.5 text-center first:border-l-0 md:px-2 md:py-2 dark:border-zinc-800 ${
                      isToday ? "border-b-[3px] border-b-brand dark:border-b-brand-300" : ""
                    }`}
                  >
                    <p
                      className={`text-[9px] uppercase tracking-wide md:text-[10px] ${
                        isToday
                          ? "font-semibold text-brand dark:text-brand-300"
                          : "text-slate-500 dark:text-zinc-400"
                      }`}
                    >
                      {weekdayPt(day)}
                    </p>
                    <p
                      className={`text-xs font-semibold md:text-sm ${
                        isToday ? "text-brand dark:text-brand-300" : "text-slate-900 dark:text-white"
                      }`}
                    >
                      {formatDate(day)}
                    </p>
                    <button
                      type="button"
                      data-agenda-close-menu
                      onClick={() => onToggleCloseMenu(key)}
                      title="Fechar período"
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      className="absolute right-0.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-slate-300 transition hover:bg-slate-100 hover:text-slate-700 md:right-1 dark:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                    >
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <circle cx="12" cy="5" r="2" />
                        <circle cx="12" cy="12" r="2" />
                        <circle cx="12" cy="19" r="2" />
                      </svg>
                    </button>
                    {menuOpen && (
                      <div
                        role="menu"
                        data-agenda-close-menu
                        className="absolute right-0 top-full z-50 mt-1 w-48 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 text-left shadow-lg dark:border-zinc-700 dark:bg-zinc-800"
                      >
                        {!blockItem && (
                          <>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => onBlockPeriod(key, "day")}
                              className="block w-full px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-50 dark:text-zinc-200 dark:hover:bg-zinc-700"
                            >
                              Fechar dia
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => onBlockPeriod(key, "morning")}
                              className="block w-full px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-50 dark:text-zinc-200 dark:hover:bg-zinc-700"
                            >
                              Fechar manhã
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => onBlockPeriod(key, "afternoon")}
                              className="block w-full px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-50 dark:text-zinc-200 dark:hover:bg-zinc-700"
                            >
                              Fechar tarde
                            </button>
                            {canManageBlocks && <div className="my-1 border-t border-slate-100 dark:border-zinc-700" />}
                          </>
                        )}
                        {canManageBlocks && (
                          <button
                            type="button"
                            role="menuitem"
                            data-agenda-close-menu
                            onClick={() => { onToggleCloseMenu(key); onOpenBlockPeriod(key); }}
                            className="block w-full px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-50 dark:text-zinc-200 dark:hover:bg-zinc-700"
                          >
                            Fechar período (1 dia+)
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {days.some((d) => !!blockForDay(keyDay(d))) && (
            <div className="flex border-b border-slate-200 dark:border-zinc-800">
              <div className="w-11 shrink-0 border-r border-slate-200 bg-white md:w-14 dark:border-zinc-800 dark:bg-zinc-900 flex items-center justify-end px-1 md:px-1.5">
                <span className="text-[8px] leading-tight text-slate-400 dark:text-zinc-500 text-right">o dia<br/>todo</span>
              </div>
              <div className={`grid min-w-0 flex-1 ${days.length === 1 ? "grid-cols-1" : "grid-cols-7"}`}>
                {days.map((day) => {
                  const key = keyDay(day);
                  const blockItem = blockForDay(key);
                  return (
                    <div key={key} className="border-l border-slate-200 px-1 py-1 first:border-l-0 dark:border-zinc-800">
                      {blockItem && (
                        <div className="flex items-center gap-0.5 rounded bg-brand px-2 py-0.5 text-white">
                          <span className="flex-1 truncate text-[11px] font-medium leading-tight">
                            {blockItem.label ?? "Fechado"}
                          </span>
                          {canManageBlocks && (
                            <button
                              type="button"
                              onClick={() => onDeleteBlock(blockItem.id, key)}
                              title="Abrir este dia"
                              className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-white/70 hover:text-white"
                            >
                              <svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round">
                                <path d="M18 6L6 18M6 6l12 12" />
                              </svg>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          </div>

          <div className="flex min-w-0">
            <div className="sticky left-0 z-20 w-11 shrink-0 border-r border-slate-200 bg-white md:w-14 dark:border-zinc-800 dark:bg-zinc-900">
              {hours.filter((h) => h >= collapsedBefore).map((h) => (
                <div
                  key={h}
                  className="relative box-border pr-1 text-right text-[10px] text-slate-500 md:pr-2 md:text-[11px] dark:text-zinc-400"
                  style={{ height: pixelsPerHour }}
                  onMouseEnter={() => setHoveredHour(h)}
                  onMouseLeave={() => setHoveredHour(null)}
                >
                  {h === collapsedBefore && collapsedBefore > 0 ? (
                    <button
                      type="button"
                      title={`Mostrar horas ocultas (00:00–${String(collapsedBefore).padStart(2,"0")}:00)`}
                      onClick={() => setCollapsedBefore(0)}
                      className="absolute left-0.5 top-1/2 -translate-y-1/2 flex h-4 w-4 items-center justify-center rounded text-slate-400 hover:text-brand"
                    >
                      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                  ) : hoveredHour === h && h > 0 ? (
                    <button
                      type="button"
                      title={`Ocultar horas acima de ${String(h).padStart(2,"0")}:00`}
                      onClick={() => { setCollapsedBefore(h); setHoveredHour(null); }}
                      className="absolute left-0.5 top-1/2 -translate-y-1/2 flex h-4 w-4 items-center justify-center rounded text-slate-400 hover:text-brand"
                    >
                      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
                      </svg>
                    </button>
                  ) : null}
                  {String(h).padStart(2, "0")}:00
                </div>
              ))}
            </div>

          <div
            className={`grid min-w-0 flex-1 border-slate-200 dark:border-zinc-800 ${
              days.length === 1 ? "grid-cols-1" : "grid-cols-7"
            }`}
          >
            {days.map((day) => {
              const key = keyDay(day);
              const list = eventsByDay.get(key) ?? [];
              const isBlocked = !!blockForDay(key);

              const handleDragOver = (ev: React.DragEvent) => {
                if (isBlocked) { ev.preventDefault(); ev.dataTransfer.dropEffect = "none"; return; }
                ev.preventDefault();
                ev.dataTransfer.dropEffect = "move";
                setDropTargetKey(key);
                const col = (ev.currentTarget as HTMLElement).closest("[data-day-column]") as HTMLElement | null;
                if (!col) return;
                const { startMin, startTopPx } = snapPositionFromCardTopInColumn(
                  ev.clientY,
                  col,
                  dragPointerOffsetYRef.current,
                  pixelsPerHour
                );
                const dragId = activeDragIdRef.current;
                const item = dragId ? events.find((x) => x.id === dragId) : undefined;
                const durationMin = item ? (+new Date(item.endAt) - +new Date(item.startAt)) / 60000 : 0;
                const endTopPx = Math.min(gridHeightPx, startTopPx + (durationMin / 60) * pixelsPerHour);
                setDragPreview({
                  columnKey: key,
                  startTopPx,
                  endTopPx,
                  startLabel: minutesToHHMM(startMin),
                });
              };

              const performDrop = (ev: React.DragEvent) => {
                ev.preventDefault();
                if (isBlocked) return;
                setDropTargetKey(null);
                setDragPreview(null);
                const id = ev.dataTransfer.getData("text/plain");
                if (!id) return;
                const item = events.find((x) => x.id === id);
                if (!item) return;
                const col = (ev.currentTarget as HTMLElement).closest("[data-day-column]") as HTMLElement | null;
                if (!col) return;
                const { startMin } = snapPositionFromCardTopInColumn(
                  ev.clientY,
                  col,
                  dragPointerOffsetYRef.current,
                  pixelsPerHour
                );
                const ds = dayBRTStart(day);
                const newStart = new Date(ds + startMin * 60000);
                const durationMs = +new Date(item.endAt) - +new Date(item.startAt);
                const newEnd = new Date(newStart.getTime() + durationMs);
                if (newEnd <= newStart) return;
                void onMoveEvent(id, newStart.toISOString(), newEnd.toISOString());
              };

              const openSlotAtClientY = (clientY: number, col: HTMLElement) => {
                const startMin = startMinutesFromColumnYForHourSlot(clientY, col, pixelsPerHour);
                const ds = dayBRTStart(day);
                const newStart = new Date(ds + startMin * 60000);
                const newEnd = new Date(newStart.getTime() + SLOT_CLICK_DURATION_MIN * 60000);
                onSlotClick(newStart.toISOString(), newEnd.toISOString());
              };

              const handleSlotClick = (ev: React.MouseEvent) => {
                ev.preventDefault();
                if (isBlocked) return;
                const col = (ev.currentTarget as HTMLElement).closest("[data-day-column]") as HTMLElement | null;
                if (!col) return;
                openSlotAtClientY(ev.clientY, col);
              };

              const isToday =
                day.getFullYear() === now.getFullYear() &&
                day.getMonth() === now.getMonth() &&
                day.getDate() === now.getDate();

              return (
                <div
                  key={key}
                  className={`relative overflow-hidden border-l border-slate-200 first:border-l-0 dark:border-zinc-800 ${
                    isBlocked
                      ? "bg-slate-50/80 dark:bg-zinc-800/40"
                      : dropTargetKey === key
                      ? "ring-2 ring-inset ring-blue-400/80 dark:ring-blue-500/60"
                      : ""
                  }`}
                  style={{ height: (HOURS_COUNT - collapsedBefore) * pixelsPerHour }}
                >
                <div
                  data-day-column
                  className="relative"
                  style={{
                    minHeight: gridHeightPx,
                    marginTop: -(collapsedBefore * pixelsPerHour),
                  }}
                  onDragOver={handleDragOver}
                  onDragLeave={(ev) => {
                    if (!ev.currentTarget.contains(ev.relatedTarget as Node)) {
                      setDropTargetKey(null);
                    }
                  }}
                  onDrop={performDrop}
                >
                  {isToday && (
                    <div
                      className="pointer-events-none absolute left-0 right-0 z-[15] flex items-center"
                      style={{ top: nowTopPx }}
                      aria-hidden="true"
                    >
                      <span className="-ml-1 inline-block h-2.5 w-2.5 rounded-full bg-red-500 dark:bg-red-400" />
                      <span className="h-px flex-1 bg-red-500 dark:bg-red-400" />
                    </div>
                  )}
                  {dragPreview?.columnKey === key && (
                    <>
                      <div
                        className="pointer-events-none absolute left-0 right-0 z-[18] border-t-2 border-dashed border-blue-600 dark:border-blue-400"
                        style={{ top: dragPreview.startTopPx }}
                      />
                      {dragPreview.endTopPx - dragPreview.startTopPx > 3 && (
                        <div
                          className="pointer-events-none absolute left-0 right-0 z-[18] border-t border-dashed border-blue-400/80 dark:border-blue-500/60"
                          style={{ top: dragPreview.endTopPx }}
                        />
                      )}
                      <div
                        className="pointer-events-none absolute left-1 z-[19] max-w-[calc(100%-0.5rem)] rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-medium text-white shadow-sm dark:bg-blue-500"
                        style={{ top: Math.max(0, dragPreview.startTopPx - 20) }}
                      >
                        {dragPreview.startLabel}
                      </div>
                    </>
                  )}
                  <div className="pointer-events-none absolute inset-0 z-0">
                    {hours.map((h) => (
                      <div
                        key={h}
                        className="box-border border-t border-slate-200/90 dark:border-zinc-600"
                        style={{ height: pixelsPerHour }}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    aria-label="Clique para criar um compromisso nesta hora"
                    className={`absolute inset-0 z-[2] touch-manipulation bg-transparent ${isBlocked ? "cursor-not-allowed" : "cursor-cell"}`}
                    onClick={handleSlotClick}
                  />
                  <div className="pointer-events-none relative z-[5] min-h-0">
                    {clusterOverlappingEvents(list, day, pixelsPerHour).map((cluster) => {
                      const deckKey = clusterDeckKey(key, cluster);
                      const expanded = expandedDeckKey === deckKey;
                      const n = cluster.length;
                      const rot = deckCarouselRotation[deckKey] ?? 0;
                      const displayOrder =
                        n <= 1 || expanded
                          ? cluster
                          : Array.from({ length: n }, (_, pos) => cluster[(pos + rot) % n]!);

                      const renderCard = (e: EventItem, stackIndex: number) => {
                        const layout = eventLayoutInDay(day, e, pixelsPerHour);
                        if (!layout) return null;
                        /** Pilha colapsada: só o de cima (maior z-index) fica nítido; os de trás levam blur suave. */
                        const isBackInDeck = n > 1 && !expanded && stackIndex < n - 1;
                        const deckStyle =
                          n > 1 && !expanded
                            ? {
                                left: `calc(2px + ${stackIndex * DECK_STACK_PX}px)`,
                                right: `calc(2px + ${(n - 1 - stackIndex) * DECK_STACK_PX}px)`,
                              }
                            : n > 1 && expanded
                              ? {
                                  left: `calc(2px + (100% - 8px) * ${stackIndex} / ${n})`,
                                  width: `calc((100% - 8px) / ${n} - 4px)`,
                                  right: "auto",
                                }
                              : { left: 2, right: 2 };

                        return (
                          <button
                            key={e.id}
                            type="button"
                            draggable
                            onDragStart={(ev) => {
                              activeDragIdRef.current = e.id;
                              const el = ev.currentTarget as HTMLElement;
                              const r = el.getBoundingClientRect();
                              dragPointerOffsetYRef.current = ev.clientY - r.top;
                              ev.dataTransfer.setData("text/plain", e.id);
                              ev.dataTransfer.effectAllowed = "move";
                            }}
                            onDragEnd={() => {
                              activeDragIdRef.current = null;
                              dragPointerOffsetYRef.current = 0;
                              setDropTargetKey(null);
                              setDragPreview(null);
                            }}
                            onDragOver={handleDragOver}
                            onDrop={performDrop}
                            onClick={() => onSelectEvent(e)}
                            className={`pointer-events-auto absolute cursor-grab overflow-hidden rounded border px-1.5 py-0.5 text-left active:cursor-grabbing hover:brightness-[0.98] dark:hover:brightness-110 ${agendaEventCardClasses(e.userColorKey)} ${
                              isBackInDeck
                                ? "blur-[1.25px] opacity-[0.88] saturate-[0.88] dark:opacity-[0.85] dark:saturate-[0.75]"
                                : ""
                            }`}
                            style={{
                              top: layout.topPx,
                              height: layout.heightPx,
                              minHeight: 22,
                              zIndex: 10 + stackIndex,
                              ...deckStyle,
                            }}
                          >
                            <div className="min-w-0 w-full">
                              <p className="flex min-w-0 flex-col text-left leading-tight">
                                <span
                                  className={`shrink-0 text-[10px] font-medium ${agendaEventTimeClasses(e.userColorKey)}`}
                                >
                                  {formatTime(e.startAt)} – {formatTime(e.endAt)}
                                </span>
                                <span
                                  className={`min-w-0 truncate text-[10px] font-semibold ${agendaEventTitleClasses(e.userColorKey)}`}
                                >
                                  {e.title}
                                </span>
                              </p>
                              <p className={`truncate text-[10px] ${agendaEventMetaClasses(e.userColorKey)}`}>
                                {e.userName}
                              </p>
                            </div>
                          </button>
                        );
                      };

                      if (n === 1) {
                        return <Fragment key={deckKey}>{renderCard(cluster[0]!, 0)}</Fragment>;
                      }

                      const minTop = Math.min(
                        ...cluster.map((e) => eventLayoutInDay(day, e, pixelsPerHour)!.topPx)
                      );

                      return (
                        <Fragment key={deckKey}>
                          {displayOrder.map((e, stackIndex) => renderCard(e, stackIndex))}
                          <div
                            className="pointer-events-auto absolute z-[35] flex items-center gap-px rounded border border-slate-200/70 bg-white/70 px-px py-px shadow-sm opacity-70 backdrop-blur-[2px] transition-opacity hover:opacity-100 dark:border-zinc-600/70 dark:bg-zinc-900/70"
                            style={{ top: Math.max(0, minTop - 14), right: 4 }}
                          >
                            {!expanded && (
                              <button
                                type="button"
                                aria-label="Compromisso anterior na pilha"
                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-brand-50 hover:text-slate-600 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  setDeckCarouselRotation((prev) => ({
                                    ...prev,
                                    [deckKey]: ((prev[deckKey] ?? 0) + n - 1) % n,
                                  }));
                                }}
                              >
                                <svg
                                  className="h-2.5 w-2.5"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                  strokeWidth={2.5}
                                  aria-hidden
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                                </svg>
                              </button>
                            )}
                            <button
                              type="button"
                              aria-expanded={expanded}
                              aria-label={
                                expanded
                                  ? "Recolher pilha de compromissos"
                                  : `Mostrar mais ${n - 1} compromissos sobrepostos`
                              }
                              className="flex h-5 min-w-[1.1rem] shrink-0 items-center justify-center rounded px-0.5 text-[9px] font-medium leading-none text-slate-500 hover:bg-brand-50 hover:text-slate-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                setExpandedDeckKey((k) => (k === deckKey ? null : deckKey));
                              }}
                            >
                              {expanded ? "−" : `+${n - 1}`}
                            </button>
                            {!expanded && (
                              <button
                                type="button"
                                aria-label="Próximo compromisso na pilha"
                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-brand-50 hover:text-slate-600 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  setDeckCarouselRotation((prev) => ({
                                    ...prev,
                                    [deckKey]: ((prev[deckKey] ?? 0) + 1) % n,
                                  }));
                                }}
                              >
                                <svg
                                  className="h-2.5 w-2.5"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                  strokeWidth={2.5}
                                  aria-hidden
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                                </svg>
                              </button>
                            )}
                          </div>
                        </Fragment>
                      );
                    })}
                  </div>
                </div>
                </div>
              );
            })}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Minutos desde o início do dia âncora (hora local), inclusive atravessando meia-noite. */
function minutesSinceDayStart(dayAnchor: Date, instant: Date) {
  const sod = startOfDay(dayAnchor).getTime();
  return (instant.getTime() - sod) / 60000;
}

function eventLayoutInDay(day: Date, e: EventItem, pixelsPerHour = PIXELS_PER_HOUR) {
  const ds = dayBRTStart(day);
  const de = ds + 86400000;

  const startMs = new Date(e.startAt).getTime();
  const endMs = new Date(e.endAt).getTime();
  const clipStart = Math.max(startMs, ds);
  const clipEnd = Math.min(endMs, de);
  if (!(clipEnd > clipStart)) return null;

  const startMin = (clipStart - ds) / 60000;
  const endMin = (clipEnd - ds) / 60000;
  if (endMin <= startMin) return null;

  const topPx = (startMin / 60) * pixelsPerHour;
  const heightPx = Math.max(((endMin - startMin) / 60) * pixelsPerHour, 22);
  return { topPx, heightPx };
}

function eventsOverlapInDay(a: EventItem, b: EventItem, day: Date): boolean {
  const ds = dayBRTStart(day);
  const de = ds + 86400000;
  const aLo = Math.max(new Date(a.startAt).getTime(), ds);
  const aHi = Math.min(new Date(a.endAt).getTime(), de);
  const bLo = Math.max(new Date(b.startAt).getTime(), ds);
  const bHi = Math.min(new Date(b.endAt).getTime(), de);
  if (aHi <= aLo || bHi <= bLo) return false;
  return aLo < bHi && bLo < aHi;
}

function clusterOverlappingEvents(events: EventItem[], day: Date, pixelsPerHour: number): EventItem[][] {
  const withLayout = events.filter((e) => eventLayoutInDay(day, e, pixelsPerHour));
  const n = withLayout.length;
  if (n === 0) return [];
  const parent = Array.from({ length: n }, (_, i) => i);
  function find(i: number): number {
    if (parent[i] !== i) parent[i] = find(parent[i]);
    return parent[i];
  }
  function union(i: number, j: number) {
    const pi = find(i);
    const pj = find(j);
    if (pi !== pj) parent[pi] = pj;
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (eventsOverlapInDay(withLayout[i], withLayout[j], day)) union(i, j);
    }
  }
  const map = new Map<number, EventItem[]>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    if (!map.has(r)) map.set(r, []);
    map.get(r)!.push(withLayout[i]);
  }
  return Array.from(map.values()).map((c) =>
    [...c].sort((x, y) => +new Date(x.startAt) - +new Date(y.startAt))
  );
}

function clusterDeckKey(dayKey: string, cluster: EventItem[]) {
  return `${dayKey}:${cluster
    .map((e) => e.id)
    .sort()
    .join(",")}`;
}

function EventForm({
  companyId,
  currentUserId,
  members,
  clients = [],
  rooms,
  submitLabel,
  action,
  initial,
  slotDefaults,
  defaultLeadMinutes = null,
  onSubmitted,
  onDelete,
}: {
  companyId: string;
  currentUserId?: string;
  members: Member[];
  clients?: Member[];
  rooms: Room[];
  submitLabel: string;
  action: (formData: FormData) => Promise<void>;
  initial?: EventItem;
  /** Preenchimento ao criar a partir de um clique na grade (30 min). */
  slotDefaults?: { startIso: string; endIso: string };
  /** Minutos de antecedência padrão do perfil do usuário, usado quando o evento não tem alarme próprio. */
  defaultLeadMinutes?: number | null;
  onSubmitted: () => void;
  onDelete?: () => void;
}) {
  const [activeTab, setActiveTab] = useState<0 | 1>(0);
  const [error, setError] = useState<string | null>(null);
  const [rsvpStatus, setRsvpStatus] = useState<"ACCEPTED" | "REJECTED" | "PENDING" | null>(null);
  const [rsvpLoading, setRsvpLoading] = useState(false);
  const startRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLInputElement>(null);

  // Detect if logged-in user is an invitee on this event
  const myInvite = initial && currentUserId
    ? initial.invites.find((inv) => inv.userId === currentUserId) ?? null
    : null;
  const displayRsvpStatus = rsvpStatus ?? (myInvite?.status as "ACCEPTED" | "REJECTED" | "PENDING" | null);

  // Organizer name for GuestPicker header chip
  const organizerName = initial
    ? members.find((m) => m.id === initial.createdById)?.name ?? "Organizador"
    : currentUserId
    ? members.find((m) => m.id === currentUserId)?.name ?? "Organizador"
    : "Organizador";
  const organizerUserId = initial?.createdById ?? currentUserId ?? null;

  async function handleRsvp(status: "ACCEPTED" | "REJECTED") {
    if (!myInvite) return;
    setRsvpLoading(true);
    try {
      await respondEventInvite(myInvite.id, status);
      setRsvpStatus(status);
    } catch {
      // silencioso — status permanece inalterado
    } finally {
      setRsvpLoading(false);
    }
  }

  function syncEndAfterStart() {
    const startInput = startRef.current;
    const endInput = endRef.current;
    if (!startInput || !endInput) return;
    const form = startInput.form;
    if (!form) return;
    const startDate = (form.elements.namedItem("startDate") as HTMLInputElement | null)?.value ?? "";
    const startTime = (form.elements.namedItem("startTime") as HTMLInputElement | null)?.value ?? "";
    const endDateInput = form.elements.namedItem("endDate") as HTMLInputElement | null;
    const endTimeInput = form.elements.namedItem("endTime") as HTMLInputElement | null;
    if (!startDate || !startTime || !endDateInput || !endTimeInput) return;
    const endDate = endDateInput.value;
    const endTime = endTimeInput.value;

    const start = new Date(`${startDate}T${startTime}:00-03:00`);
    const end = new Date(`${endDate}T${endTime}:00-03:00`);
    if (!Number.isFinite(+start)) return;
    if (!Number.isFinite(+end) || end <= start) {
      const fixedEnd = new Date(start.getTime() + 3600000);
      endDateInput.value = toDatePart(fixedEnd.toISOString());
      endTimeInput.value = toTimePart(fixedEnd.toISOString());
    }
  }

  const tabs = [
    {
      label: "Dados do Compromisso",
      icon: (
        <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" />
        </svg>
      ),
    },
    {
      label: "Participantes e Local",
      icon: (
        <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z" />
        </svg>
      ),
    },
  ] as const;

  return (
    <form
      action={async (formData) => {
        try {
          setError(null);
          const meetingLink = String(formData.get("meetingLink") ?? "").trim();
          if (meetingLink) {
            try {
              new URL(meetingLink);
            } catch {
              setError("Link inválido — use o formato completo (ex: https://meet.google.com/…)");
              return;
            }
          }
          const startDate = String(formData.get("startDate") ?? "");
          const startTime = String(formData.get("startTime") ?? "");
          const endDate = String(formData.get("endDate") ?? "");
          const endTime = String(formData.get("endTime") ?? "");
          formData.set("startAt", `${startDate}T${startTime}:00-03:00`);
          formData.set("endAt", `${endDate}T${endTime}:00-03:00`);
          await action(formData);
          onSubmitted();
        } catch (e) {
          // Em produção, Next.js substitui o e.message da server action por uma
          // mensagem genérica. Por isso usamos sempre uma mensagem amigável aqui.
          const raw = e instanceof Error ? e.message : "";
          const isNextGeneric = raw.includes("Server Components") || raw.includes("digest");
          setError(isNextGeneric
            ? "Não foi possível salvar o compromisso. Verifique os dados e tente novamente."
            : (raw || "Não foi possível salvar o compromisso."));
        }
      }}
      className="flex flex-col gap-0"
    >
      {/* Hidden inputs — always in DOM regardless of active tab */}
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="companyId" value={companyId} />

      {/* Error banner */}
      {error && (
        <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </p>
      )}

      {/* Tab switcher */}
      <div className="mb-4 flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-zinc-700 dark:bg-zinc-800/60">
        {tabs.map((tab, idx) => (
          <button
            key={tab.label}
            type="button"
            onClick={() => setActiveTab(idx as 0 | 1)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              activeTab === idx
                ? "bg-white text-slate-900 shadow-sm dark:bg-zinc-900 dark:text-white"
                : "text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            {tab.icon}
            <span className="hidden sm:inline">{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ─── Tab 0: Dados do Compromisso ─── */}
      <div className={`space-y-4 ${activeTab === 0 ? "block" : "hidden"}`}>
        <Field label="Título" name="title" defaultValue={initial?.title} required />
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Descrição</label>
          <textarea
            name="description"
            defaultValue={initial?.description ?? ""}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
            rows={3}
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field
            label="Data início"
            name="startDate"
            type="date"
            defaultValue={
              initial ? toDatePart(initial.startAt) : slotDefaults ? toDatePart(slotDefaults.startIso) : ""
            }
            required
            inputRef={startRef}
            onChange={syncEndAfterStart}
          />
          <TimeSelect
            label="Hora início (24h)"
            name="startTime"
            value={
              initial
                ? toTimePart(initial.startAt)
                : slotDefaults
                  ? toTimePart(slotDefaults.startIso)
                  : "09:00"
            }
            onChange={syncEndAfterStart}
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field
            label="Data fim"
            name="endDate"
            type="date"
            defaultValue={
              initial ? toDatePart(initial.endAt) : slotDefaults ? toDatePart(slotDefaults.endIso) : ""
            }
            required
            inputRef={endRef}
          />
          <TimeSelect
            label="Hora fim (24h)"
            name="endTime"
            value={
              initial
                ? toTimePart(initial.endAt)
                : slotDefaults
                  ? toTimePart(slotDefaults.endIso)
                  : "10:00"
            }
          />
        </div>

        {/* Alarm selector */}
        <AlarmSelector
          defaultValue={initial?.reminderMinutes ?? null}
          defaultLeadMinutes={defaultLeadMinutes}
        />
      </div>

      {/* ─── Tab 1: Participantes e Local ─── */}
      <div className={`space-y-4 ${activeTab === 1 ? "block" : "hidden"}`}>
        <GuestPicker
          members={members}
          clients={clients}
          currentUserId={currentUserId}
          organizerName={organizerName}
          organizerUserId={organizerUserId}
          initialInvites={initial?.invites ?? []}
        />

        {/* RSVP section — shown when the current user is an invitee */}
        {myInvite && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-zinc-700 dark:bg-zinc-800/50">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Sua presença
            </p>
            {displayRsvpStatus === "PENDING" && (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={rsvpLoading}
                  onClick={() => handleRsvp("ACCEPTED")}
                  className="flex-1 rounded-lg bg-green-600 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                >
                  ✓ Confirmar
                </button>
                <button
                  type="button"
                  disabled={rsvpLoading}
                  onClick={() => handleRsvp("REJECTED")}
                  className="flex-1 rounded-lg bg-red-100 py-2 text-sm font-semibold text-red-700 hover:bg-red-200 disabled:opacity-60 dark:bg-red-900/30 dark:text-red-300"
                >
                  ✕ Recusar
                </button>
              </div>
            )}
            {displayRsvpStatus === "ACCEPTED" && (
              <p className="text-sm font-medium text-green-700 dark:text-green-400">✅ Presença confirmada</p>
            )}
            {displayRsvpStatus === "REJECTED" && (
              <p className="text-sm font-medium text-red-600 dark:text-red-400">❌ Presença recusada</p>
            )}
          </div>
        )}

        {/* Meeting link */}
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Link da Reunião
          </label>
          <div className="relative mt-1">
            <div className="pointer-events-none absolute inset-y-0 left-3 flex items-center">
              <svg className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244" />
              </svg>
            </div>
            <input
              type="url"
              name="meetingLink"
              defaultValue={initial?.meetingLink ?? ""}
              placeholder="https://meet.google.com/…"
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
            />
          </div>
          {initial?.meetingLink && (
            <a
              href={initial.meetingLink}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-xs text-brand hover:underline"
            >
              Abrir link ↗
            </a>
          )}
        </div>

        {/* Room selector */}
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Sala
          </label>
          {rooms.length === 0 ? (
            <p className="mt-1 text-xs text-slate-400 dark:text-zinc-500">
              Nenhuma sala cadastrada.{" "}
              <a href="/dashboard/salas" className="text-brand hover:underline">
                Cadastrar salas ↗
              </a>
            </p>
          ) : (
            <select
              name="roomId"
              defaultValue={initial?.roomId ?? ""}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
            >
              <option value="">— Sem sala —</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Footer: always visible */}
      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-zinc-800">
        <div>
          {onDelete && (
            <button type="button" onClick={onDelete} className="rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30">
              Excluir
            </button>
          )}
        </div>
        <button
          type="submit"
          className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-zinc-900"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

type AlarmUnit = "minutes" | "hours" | "days";

function minutesToDisplay(minutes: number): { value: number; unit: AlarmUnit } {
  if (minutes >= 1440 && minutes % 1440 === 0) return { value: minutes / 1440, unit: "days" };
  if (minutes >= 60 && minutes % 60 === 0) return { value: minutes / 60, unit: "hours" };
  return { value: minutes, unit: "minutes" };
}

function displayToMinutes(value: number, unit: AlarmUnit): number {
  if (unit === "days") return value * 1440;
  if (unit === "hours") return value * 60;
  return value;
}

function AlarmSelector({
  defaultValue,
  defaultLeadMinutes = null,
}: {
  defaultValue: number | null;
  /** Minutos de antecedência padrão do perfil do usuário, usado como fallback para novos eventos. */
  defaultLeadMinutes?: number | null;
}) {
  // Para novos eventos (defaultValue === null), usa a preferência do perfil
  // do usuário (defaultLeadMinutes). Caso não haja preferência, usa 30 min.
  // Para eventos existentes, usa o valor salvo no banco.
  const effectiveDefault = defaultValue ?? defaultLeadMinutes ?? 30;
  const init = minutesToDisplay(effectiveDefault);
  const [enabled, setEnabled] = useState(true);
  const [inputValue, setInputValue] = useState(String(init.value));
  const [unit, setUnit] = useState<AlarmUnit>(init.unit);

  const numValue = Math.max(1, parseInt(inputValue, 10) || 1);
  const totalMinutes = enabled ? displayToMinutes(numValue, unit) : 0;

  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
        Alarme
      </label>
      <input type="hidden" name="reminderMinutes" value={enabled ? String(totalMinutes) : ""} />
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        {/* Toggle Sem alarme / Com alarme */}
        <button
          type="button"
          onClick={() => setEnabled((v) => !v)}
          className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
            !enabled
              ? "border-brand bg-brand/10 text-brand dark:bg-brand-500/15 dark:text-brand-300"
              : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400"
          }`}
        >
          Sem alarme
        </button>

        {/* Number + unit — visible when enabled */}
        {enabled && (
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
            />
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as AlarmUnit)}
              className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
            >
              <option value="minutes">minuto(s)</option>
              <option value="hours">hora(s)</option>
              <option value="days">dia(s)</option>
            </select>
            <span className="text-sm text-slate-500 dark:text-zinc-400">antes</span>
          </div>
        )}
      </div>
      <p className="mt-1 text-[11px] text-slate-400 dark:text-zinc-500">
        Quando não definido, usa a antecedência padrão do perfil de cada participante.
      </p>
    </div>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  defaultValue,
  inputRef,
  onChange,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onChange?: () => void;
}) {
  return (
    <div>
      {label && <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</label>}
      <input
        ref={inputRef}
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        onChange={onChange}
        lang={type === "datetime-local" ? "pt-BR" : undefined}
        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
      />
    </div>
  );
}

function TimeSelect({
  label,
  name,
  value,
  onChange,
}: {
  label: string;
  name: string;
  value: string;
  onChange?: () => void;
}) {
  return (
    <div>
      {label && <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</label>}
      <input
        type="time"
        name={name}
        defaultValue={value}
        onChange={onChange}
        required
        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
      />
    </div>
  );
}

const STATUS_LABEL: Record<string, string> = {
  PENDING: "Pendente",
  ACCEPTED: "Confirmado",
  REJECTED: "Recusado",
};
const STATUS_COLOR: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  ACCEPTED: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  REJECTED: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
};

type GuestEntry =
  | { type: "user"; userId: string; name: string; existingStatus: string | null }
  | { type: "email"; email: string; name: string; existingStatus: string | null };

/**
 * Normaliza string para busca tolerante a maiúsculas/minúsculas e acentos.
 * Ex.: "Fábio" e "fabio" viram ambos "fabio".
 */
function normalizeForSearch(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function GuestPicker({
  members,
  clients = [],
  currentUserId,
  organizerName,
  organizerUserId,
  initialInvites,
}: {
  members: Member[];
  clients?: Member[];
  currentUserId?: string;
  organizerName: string;
  organizerUserId: string | null;
  initialInvites: InviteEntry[];
}) {
  const allPeople = useMemo(() => [...members, ...clients], [members, clients]);

  const [guests, setGuests] = useState<GuestEntry[]>(() =>
    initialInvites.map((inv): GuestEntry =>
      inv.userId
        ? {
            type: "user",
            userId: inv.userId,
            name: inv.name ?? allPeople.find((m) => m.id === inv.userId)?.name ?? inv.userId,
            existingStatus: inv.status,
          }
        : {
            type: "email",
            email: inv.email ?? "",
            name: inv.name ?? inv.email ?? "",
            existingStatus: inv.status,
          }
    )
  );

  const [memberSearch, setMemberSearch] = useState("");
  const [memberDropdownOpen, setMemberDropdownOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState("");
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const memberSearchRef = useRef<HTMLDivElement>(null);
  const clientSearchRef = useRef<HTMLDivElement>(null);

  // Close member dropdown on outside click
  useEffect(() => {
    if (!memberDropdownOpen) return;
    function handler(e: MouseEvent) {
      if (memberSearchRef.current && !memberSearchRef.current.contains(e.target as Node)) {
        setMemberDropdownOpen(false);
        setMemberSearch("");
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [memberDropdownOpen]);

  // Close client dropdown on outside click
  useEffect(() => {
    if (!clientDropdownOpen) return;
    function handler(e: MouseEvent) {
      if (clientSearchRef.current && !clientSearchRef.current.contains(e.target as Node)) {
        setClientDropdownOpen(false);
        setClientSearch("");
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [clientDropdownOpen]);

  const addedUserIds = new Set(guests.filter((g) => g.type === "user").map((g) => (g as { userId: string }).userId));

  // Exclude: already-added users, the organizer, and the current user
  const exclusions = new Set([...addedUserIds, organizerUserId, currentUserId].filter(Boolean) as string[]);
  const normalizedMemberQuery = normalizeForSearch(memberSearch);
  const filteredMembers = members.filter(
    (m) => !exclusions.has(m.id) && normalizeForSearch(m.name).includes(normalizedMemberQuery)
  );
  const normalizedClientQuery = normalizeForSearch(clientSearch);
  const filteredClients = clients.filter(
    (c) => !exclusions.has(c.id) && normalizeForSearch(c.name).includes(normalizedClientQuery)
  );

  function addUser(member: Member) {
    setGuests((prev) => [...prev, { type: "user", userId: member.id, name: member.name, existingStatus: null }]);
    setMemberSearch("");
    setMemberDropdownOpen(false);
  }

  function addClient(client: Member) {
    setGuests((prev) => [...prev, { type: "user", userId: client.id, name: client.name, existingStatus: null }]);
    setClientSearch("");
    setClientDropdownOpen(false);
  }

  function addEmail() {
    const email = emailInput.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    if (guests.some((g) => g.type === "email" && (g as { email: string }).email === email)) return;
    setGuests((prev) => [...prev, { type: "email", email, name: email, existingStatus: null }]);
    setEmailInput("");
  }

  function removeGuest(idx: number) {
    setGuests((prev) => prev.filter((_, i) => i !== idx));
  }

  function GuestChip({
    label,
    statusKey,
    removable,
    onRemove,
    isEmail,
    hiddenName,
    hiddenValue,
  }: {
    label: string;
    statusKey?: string | null;
    removable?: boolean;
    onRemove?: () => void;
    isEmail?: boolean;
    hiddenName?: string;
    hiddenValue?: string;
  }) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-800">
        {isEmail ? (
          <svg className="h-3 w-3 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" />
          </svg>
        ) : (
          <svg className="h-3 w-3 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
          </svg>
        )}
        <span className="max-w-[130px] truncate text-slate-800 dark:text-slate-200">{label}</span>
        {statusKey && (
          <span className={`rounded px-1 py-0.5 text-[9px] font-semibold uppercase ${STATUS_COLOR[statusKey] ?? ""}`}>
            {STATUS_LABEL[statusKey] ?? statusKey}
          </span>
        )}
        {removable && onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label="Remover convidado"
            className="ml-0.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            ×
          </button>
        )}
        {hiddenName && hiddenValue && <input type="hidden" name={hiddenName} value={hiddenValue} />}
      </span>
    );
  }

  const allMembers = members.filter((m) => !exclusions.has(m.id));

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Participantes</label>

      <div className="flex flex-wrap gap-2">
        {/* Organizer chip — always shown, non-removable, ACCEPTED */}
        <GuestChip label={organizerName} statusKey="ACCEPTED" removable={false} />

        {/* Guest chips */}
        {guests.map((g, idx) => (
          <GuestChip
            key={idx}
            label={g.name}
            statusKey={g.existingStatus}
            removable
            onRemove={() => removeGuest(idx)}
            isEmail={g.type === "email"}
            hiddenName={g.type === "user" ? "guestUserIds" : "guestEmails"}
            hiddenValue={g.type === "user" ? (g as { userId: string }).userId : (g as { email: string }).email}
          />
        ))}
      </div>

      {/* Internal member search */}
      {allMembers.length > 0 && (
        <div ref={memberSearchRef} className="relative">
          <input
            type="text"
            placeholder="Buscar colaborador para convidar…"
            value={memberSearch}
            onChange={(e) => {
              setMemberSearch(e.target.value);
              setMemberDropdownOpen(true);
            }}
            onFocus={() => setMemberDropdownOpen(true)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
          />
          {memberDropdownOpen && filteredMembers.length > 0 && (
            <ul className="absolute z-20 mt-1 max-h-40 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
              {filteredMembers.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => addUser(m)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-zinc-800"
                  >
                    <svg className="h-3.5 w-3.5 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                    </svg>
                    {m.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {memberDropdownOpen && filteredMembers.length === 0 && memberSearch && (
            <div className="absolute z-20 mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-500 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-slate-400">
              Nenhum colaborador encontrado
            </div>
          )}
        </div>
      )}

      {/* Client search */}
      {clients.length > 0 && (
        <div ref={clientSearchRef} className="relative">
          <input
            type="text"
            placeholder="Buscar cliente para convidar…"
            value={clientSearch}
            onChange={(e) => {
              setClientSearch(e.target.value);
              setClientDropdownOpen(true);
            }}
            onFocus={() => setClientDropdownOpen(true)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
          />
          {clientDropdownOpen && filteredClients.length > 0 && (
            <ul className="absolute z-20 mt-1 max-h-40 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
              {filteredClients.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => addClient(c)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-zinc-800"
                  >
                    <svg className="h-3.5 w-3.5 shrink-0 text-brand/60" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                    </svg>
                    <span className="flex-1">{c.name}</span>
                    <span className="text-[10px] font-medium text-brand/70 dark:text-brand-300/70">cliente</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {clientDropdownOpen && filteredClients.length === 0 && clientSearch && (
            <div className="absolute z-20 mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-500 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-slate-400">
              Nenhum cliente encontrado
            </div>
          )}
        </div>
      )}

      {/* External email add */}
      <div className="flex gap-2">
        <input
          type="text"
          placeholder="Convidar por e-mail externo…"
          value={emailInput}
          onChange={(e) => setEmailInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addEmail();
            }
          }}
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
        />
        <button
          type="button"
          onClick={addEmail}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:border-zinc-600 dark:text-slate-200 dark:hover:bg-zinc-800"
        >
          Adicionar
        </button>
      </div>
    </div>
  );
}

const WEEKDAYS_FULL = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
function weekdayFullPt(d: Date) {
  return WEEKDAYS_FULL[d.getDay()];
}

function startOfWeek(d: Date) {
  const date = new Date(d);
  const day = date.getDay();
  const diff = day; // 0=Sun first
  date.setDate(date.getDate() - diff);
  date.setHours(0, 0, 0, 0);
  return date;
}
function addDays(d: Date, n: number) {
  const date = new Date(d);
  date.setDate(date.getDate() + n);
  return date;
}
function addMonths(d: Date, n: number) {
  const date = new Date(d);
  date.setMonth(date.getMonth() + n);
  return date;
}
function startOfDay(d: Date) {
  const date = new Date(d);
  date.setHours(0, 0, 0, 0);
  return date;
}

/** Botão "Novo compromisso": data de hoje para início e fim, 9h–10h BRT. */
function defaultNewEventRangeForToday() {
  const todayBRT = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const start = new Date(`${todayBRT}T09:00:00-03:00`);
  const end = new Date(`${todayBRT}T10:00:00-03:00`);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

/**
 * Faixas padrão para "Fechar dia/manhã/tarde" (BRT, jornada 8h-18h).
 *
 * Recebe a chave do dia ("YYYY-MM-DD" em BRT — gerada por `keyDay`/`eventsByDay`).
 * O evento criado cai exatamente no mesmo bucket exibido pela coluna clicada.
 */
function blockingPeriodRange(dayKey: string, period: "day" | "morning" | "afternoon") {
  let startH = 8;
  let endH = 18;
  if (period === "morning") {
    startH = 8;
    endH = 12;
  } else if (period === "afternoon") {
    startH = 13;
    endH = 18;
  }
  const start = new Date(`${dayKey}T${String(startH).padStart(2, "0")}:00:00-03:00`);
  const end = new Date(`${dayKey}T${String(endH).padStart(2, "0")}:00:00-03:00`);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

function monthGridDays(d: Date) {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const start = startOfWeek(first);
  return Array.from({ length: 42 }).map((_, i) => addDays(start, i));
}
function keyDay(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function formatDate(d: Date) {
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function formatAgendaPeriodLabel(
  view: "day" | "week" | "month",
  anchorDate: Date,
  dayRef: Date,
  weekDays: Date[]
) {
  if (view === "day") {
    return dayRef.toLocaleDateString("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  }
  if (view === "week") {
    return `${formatDate(weekDays[0])} a ${formatDate(weekDays[6])}`;
  }
  const monthName = anchorDate.toLocaleDateString("pt-BR", { month: "long" });
  return monthName.charAt(0).toUpperCase() + monthName.slice(1);
}

function longestAgendaPeriodLabel(view: "day" | "week" | "month") {
  if (view === "day") return "segunda-feira, 30 de setembro";
  if (view === "week") return "30/12 a 05/01";
  return "Fevereiro";
}

function weekdayPt(d: Date) {
  return d.toLocaleDateString("pt-BR", { weekday: "short" });
}
function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}
function toDateTimeLocal(iso: string) {
  const d = new Date(iso);
  const parts = d.toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const [datePart, timePart] = parts.split(" ");
  return `${datePart}T${timePart.slice(0, 5)}`;
}
/** Milissegundos UTC da meia-noite BRT do dia representado por `d`.
 * Usa os componentes locais de `d` (dia/mês/ano) que são idênticos entre
 * SSR (UTC) e CSR (BRT) porque a navegação usa métodos locais consistentes. */
function dayBRTStart(d: Date): number {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return new Date(`${y}-${m}-${day}T00:00:00-03:00`).getTime();
}

function toDatePart(iso: string) {
  return toDateTimeLocal(iso).slice(0, 10);
}

function toTimePart(iso: string) {
  return toDateTimeLocal(iso).slice(11, 16);
}

function timeOptions() {
  const result: string[] = [];
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += 15) {
      result.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
    }
  }
  return result;
}

function BlockPeriodForm({
  defaultStart,
  error,
  onSubmit,
  onClose,
}: {
  defaultStart?: string | null;
  error: string | null;
  onSubmit: (startDate: string, endDate: string, label: string) => Promise<void>;
  onClose: () => void;
}) {
  const todayBRT = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const initial = defaultStart ?? todayBRT;
  const [startDate, setStartDate] = useState(initial);
  const [endDate, setEndDate] = useState(initial);
  useEffect(() => {
    const d = defaultStart ?? todayBRT;
    setStartDate(d);
    setEndDate(d);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultStart]);
  const [label, setLabel] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmit(startDate, endDate, label);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <p className="text-sm text-slate-500 dark:text-zinc-400">
        Marque um período como fechado. Todos os dias do intervalo serão destacados na agenda.
      </p>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Data de início
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              if (e.target.value > endDate) setEndDate(e.target.value);
            }}
            required
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Data de fim
          </label>
          <input
            type="date"
            value={endDate}
            min={startDate}
            onChange={(e) => setEndDate(e.target.value)}
            required
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
          Motivo (opcional)
        </label>
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Ex.: Recesso de Natal, Feriado municipal…"
          maxLength={80}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
        />
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-60"
        >
          {submitting ? "Salvando…" : "Fechar período"}
        </button>
      </div>
    </form>
  );
}

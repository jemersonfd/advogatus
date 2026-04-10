"use client";

import { createAgendaEvent, deleteAgendaEvent, moveAgendaEvent, updateAgendaEvent } from "@/app/actions/agenda";
import {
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

type Member = { id: string; name: string };
type EventItem = {
  id: string;
  title: string;
  description: string | null;
  startAt: string;
  endAt: string;
  userId: string;
  userName: string;
  /** Tom do advogado na agenda (`User.agendaColor`). */
  userColorKey: string | null;
};

export function OfficeAgenda({
  companyId,
  members,
  events,
}: {
  companyId: string;
  members: Member[];
  events: EventItem[];
}) {
  const [view, setView] = useState<"day" | "week" | "month">("week");
  const [anchorDate, setAnchorDate] = useState(new Date());
  const [openCreate, setOpenCreate] = useState(false);
  const [editing, setEditing] = useState<EventItem | null>(null);
  const [deleting, setDeleting] = useState<EventItem | null>(null);
  const [selectedMonthDay, setSelectedMonthDay] = useState<Date | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [createSlot, setCreateSlot] = useState<{ startIso: string; endIso: string } | null>(null);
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

  const eventsByDay = useMemo(() => {
    const map = new Map<string, EventItem[]>();
    const allDays = view === "month" ? monthDays : view === "day" ? [dayRef] : weekDays;
    for (const day of allDays) map.set(keyDay(day), []);
    for (const e of events) {
      const d = new Date(e.startAt);
      const key = keyDay(d);
      if (map.has(key)) map.get(key)!.push(e);
    }
    for (const [, list] of map) {
      list.sort((a, b) => +new Date(a.startAt) - +new Date(b.startAt));
    }
    return map;
  }, [weekDays, monthDays, dayRef, events, view]);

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

  return (
    <section className="relative mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white pb-20 md:pb-0 dark:border-zinc-800 dark:bg-zinc-900">
      <header className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 md:flex-row md:flex-wrap md:items-center md:justify-between dark:border-zinc-800">
        {/* Mobile: filtro em cima, setas embaixo */}
        <div className="flex w-full min-w-0 flex-col gap-3 md:hidden">
          <div className="flex w-full min-w-0 justify-stretch">
            <div className="flex w-full gap-2 rounded-xl border border-slate-300 bg-slate-50/90 p-1.5 dark:border-zinc-600 dark:bg-zinc-900/60">
              <button
                type="button"
                onClick={() => setView("day")}
                aria-pressed={view === "day"}
                className={`flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  view === "day"
                    ? "bg-slate-900 text-white shadow-sm dark:bg-white dark:text-zinc-900"
                    : "text-slate-600 hover:bg-white/80 dark:text-zinc-300 dark:hover:bg-zinc-800/80"
                }`}
              >
                <svg
                  className="h-5 w-5 shrink-0 opacity-90"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  aria-hidden
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6.75 3v2.25M17.25 3v2.25M4.5 19.5h15a2.25 2.25 0 002.25-2.25V6.75a2.25 2.25 0 00-2.25-2.25h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z"
                  />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 12h.008v.008H12V12z" />
                </svg>
                <span className="truncate">Dia</span>
              </button>
              <button
                type="button"
                onClick={() => setView("month")}
                aria-pressed={view === "month"}
                className={`flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  view === "month"
                    ? "bg-slate-900 text-white shadow-sm dark:bg-white dark:text-zinc-900"
                    : "text-slate-600 hover:bg-white/80 dark:text-zinc-300 dark:hover:bg-zinc-800/80"
                }`}
              >
                <svg
                  className="h-5 w-5 shrink-0 opacity-90"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  aria-hidden
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25A2.25 2.25 0 018.25 10.5H6A2.25 2.25 0 013.75 8.25V6zM13.5 6A2.25 2.25 0 0115.75 3.75h2.25A2.25 2.25 0 0121 6v2.25A2.25 2.25 0 0118 10.5h-2.25A2.25 2.25 0 0113.5 8.25V6zM13.5 15.75A2.25 2.25 0 0115.75 13.5h2.25A2.25 2.25 0 0121 15.75v2.25A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25zM3.75 15.75A2.25 2.25 0 016 13.5h2.25A2.25 2.25 0 0110.5 15.75v2.25A2.25 2.25 0 018.25 20.25H6A2.25 2.25 0 013.75 18v-2.25z"
                  />
                </svg>
                <span className="truncate">Mês</span>
              </button>
            </div>
          </div>
          <div className="flex min-w-0 max-w-full items-center justify-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                if (view === "day") setAnchorDate(addDays(anchorDate, -1));
                else if (view === "week") setAnchorDate(addDays(anchorDate, -7));
                else setAnchorDate(addMonths(anchorDate, -1));
              }}
              className="shrink-0 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-zinc-600"
            >
              ←
            </button>
            <p className="min-w-0 max-w-[min(100%,18rem)] shrink px-1 text-center text-sm font-medium text-slate-800 dark:text-zinc-100">
              {formatAgendaPeriodLabel(view, anchorDate, dayRef, weekDays)}
            </p>
            <button
              type="button"
              onClick={() => {
                if (view === "day") setAnchorDate(addDays(anchorDate, 1));
                else if (view === "week") setAnchorDate(addDays(anchorDate, 7));
                else setAnchorDate(addMonths(anchorDate, 1));
              }}
              className="shrink-0 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-zinc-600"
            >
              →
            </button>
          </div>
        </div>

        {/* Desktop / web: setas + período, depois filtro — uma linha */}
        <div className="hidden min-w-0 flex-1 flex-wrap items-center gap-2 md:flex">
          <div className="flex min-w-0 max-w-full items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                if (view === "day") setAnchorDate(addDays(anchorDate, -1));
                else if (view === "week") setAnchorDate(addDays(anchorDate, -7));
                else setAnchorDate(addMonths(anchorDate, -1));
              }}
              className="shrink-0 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-zinc-600"
            >
              ←
            </button>
            <p className="min-w-0 max-w-[min(100%,18rem)] shrink px-1 text-center text-sm font-medium text-slate-800 sm:max-w-none dark:text-zinc-100">
              {formatAgendaPeriodLabel(view, anchorDate, dayRef, weekDays)}
            </p>
            <button
              type="button"
              onClick={() => {
                if (view === "day") setAnchorDate(addDays(anchorDate, 1));
                else if (view === "week") setAnchorDate(addDays(anchorDate, 7));
                else setAnchorDate(addMonths(anchorDate, 1));
              }}
              className="shrink-0 rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-zinc-600"
            >
              →
            </button>
          </div>
          <div className="inline-flex shrink-0 rounded-md border border-slate-300 p-0.5 dark:border-zinc-600">
            {(["day", "week", "month"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded px-2 py-1 text-xs ${
                  view === v ? "bg-slate-900 text-white dark:bg-white dark:text-zinc-900" : "text-slate-600"
                }`}
              >
                {v === "day" ? "Dia" : v === "week" ? "Semana" : "Mês"}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreateSlot(defaultNewEventRangeForToday());
            setOpenCreate(true);
          }}
          className="fixed bottom-6 right-4 z-40 max-w-[calc(100vw-2rem)] rounded-full bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-lg dark:bg-white dark:text-zinc-900 md:static md:z-auto md:max-w-none md:rounded-lg md:px-3 md:py-2 md:shadow-none"
        >
          Novo compromisso
        </button>
      </header>

      {moveError && (
        <p className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
          {moveError}
        </p>
      )}

      {view === "week" && (
        <TimeGrid
          days={weekDays}
          events={events}
          eventsByDay={eventsByDay}
          onMoveEvent={handleMoveEvent}
          onSelectEvent={setEditing}
          onSlotClick={(startIso, endIso) => {
            setCreateSlot({ startIso, endIso });
            setOpenCreate(true);
          }}
        />
      )}

      {view === "day" && (
        <TimeGrid
          days={[dayRef]}
          events={events}
          eventsByDay={eventsByDay}
          onMoveEvent={handleMoveEvent}
          onSelectEvent={setEditing}
          onSlotClick={(startIso, endIso) => {
            setCreateSlot({ startIso, endIso });
            setOpenCreate(true);
          }}
        />
      )}

      {view === "month" && (
        <div className="overflow-x-auto [-webkit-overflow-scrolling:touch] md:overflow-visible">
          <div className="min-w-[min(100%,320px)] md:min-w-0">
            <div className="grid grid-cols-7 gap-px bg-slate-200 dark:bg-zinc-800">
              {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((wd) => (
                <div key={wd} className="bg-slate-50 py-1 text-center text-[9px] font-medium uppercase tracking-wide text-slate-500 dark:bg-zinc-800 dark:text-zinc-400 md:text-[10px]">
                  {wd}
                </div>
              ))}
              {monthDays.map((day) => {
                const key = keyDay(day);
                const dayEvents = eventsByDay.get(key) ?? [];
                const isCurrentMonth = day.getMonth() === anchorDate.getMonth();
                return (
                  <div
                    key={key}
                    className="flex min-h-[76px] min-w-0 flex-col bg-white p-1 dark:bg-zinc-900 md:min-h-[150px] md:p-2"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedMonthDay(day)}
                      className={`text-[10px] font-medium leading-none hover:underline md:text-xs ${
                        isCurrentMonth ? "text-slate-700 dark:text-zinc-200" : "text-slate-400"
                      }`}
                    >
                      {day.getDate()} <span className="opacity-60 text-[9px] font-normal md:text-[10px]">{weekdayFullPt(day)}</span>
                    </button>
                    <div className="mt-0.5 flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden md:mt-1 md:space-y-1">
                      {dayEvents.slice(0, 2).map((e) => (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => setEditing(e)}
                          className={`flex w-full min-w-0 flex-col gap-0 rounded px-0.5 py-0.5 text-left text-[9px] leading-tight md:px-1.5 md:py-1 md:text-xs ${agendaMonthCellButtonClasses(e.userColorKey)}`}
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
          members={members}
          submitLabel="Criar"
          action={createAgendaEvent}
          slotDefaults={createSlot ?? undefined}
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
            members={members}
            submitLabel="Salvar"
            action={updateAgendaEvent}
            initial={editing}
            onSubmitted={() => setEditing(null)}
            onDelete={() => {
              setDeleting(editing);
              setEditing(null);
            }}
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
                    const start = new Date(d); start.setHours(9, 0, 0, 0);
                    const end = new Date(d); end.setHours(10, 0, 0, 0);
                    setSelectedMonthDay(null);
                    setCreateSlot({ startIso: start.toISOString(), endIso: end.toISOString() });
                    setOpenCreate(true);
                  }}
                  className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-white dark:text-zinc-900"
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
                        className="flex w-full items-start gap-3 rounded-lg px-2 py-3 text-left hover:bg-slate-50 dark:hover:bg-zinc-800/60"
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
const DOUBLE_TAP_MS = 350;
const DOUBLE_TAP_MAX_DIST_PX = 48;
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
}: {
  days: Date[];
  events: EventItem[];
  eventsByDay: Map<string, EventItem[]>;
  onMoveEvent: (id: string, startIso: string, endIso: string) => void | Promise<void>;
  onSelectEvent: (e: EventItem) => void;
  onSlotClick: (startIso: string, endIso: string) => void;
}) {
  const hours = useMemo(() => Array.from({ length: HOURS_COUNT }, (_, h) => h), []);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
  const [dragPreview, setDragPreview] = useState<DragPreview | null>(null);
  const activeDragIdRef = useRef<string | null>(null);
  /** Distância do mouse ao topo do card no início do arrasto (referência = topo do card). */
  const dragPointerOffsetYRef = useRef(0);
  /** Duplo toque na grade (pointer touch). */
  const lastSlotTapRef = useRef<{ time: number; x: number; y: number; key: string } | null>(null);
  const [expandedDeckKey, setExpandedDeckKey] = useState<string | null>(null);
  /** Rotação do baralho (carrossel): deslocamento em relação à ordem por horário. */
  const [deckCarouselRotation, setDeckCarouselRotation] = useState<Record<string, number>>({});

  const [pixelsPerHour, setPixelsPerHour] = useState(PIXELS_PER_HOUR);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const apply = () => setPixelsPerHour(mq.matches ? PIXELS_PER_HOUR_MOBILE : PIXELS_PER_HOUR);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const gridHeightPx = pixelsPerHour * HOURS_COUNT;
  const weekMinWidth = days.length > 1 ? "min-w-[720px]" : "";

  return (
    <div className="bg-white dark:bg-zinc-900">
      <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] md:overflow-x-visible">
        <div className={weekMinWidth || "min-w-0"}>
          <div className="flex border-b border-slate-200 dark:border-zinc-800">
            <div className="w-11 shrink-0 border-r border-slate-200 bg-white md:w-14 dark:border-zinc-800 dark:bg-zinc-900" />
            <div
              className={`grid min-w-0 flex-1 gap-0 border-slate-200 dark:border-zinc-800 ${
                days.length === 1 ? "grid-cols-1" : "grid-cols-7"
              }`}
            >
              {days.map((day) => {
                const key = keyDay(day);
                return (
                  <div
                    key={key}
                    className="border-l border-slate-200 px-1 py-1.5 text-center first:border-l-0 md:px-2 md:py-2 dark:border-zinc-800"
                  >
                    <p className="text-[9px] uppercase tracking-wide text-slate-500 md:text-[10px] dark:text-zinc-400">
                      {weekdayPt(day)}
                    </p>
                    <p className="text-xs font-semibold text-slate-900 md:text-sm dark:text-white">{formatDate(day)}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex min-w-0">
            <div className="sticky left-0 z-20 w-11 shrink-0 border-r border-slate-200 bg-white md:w-14 dark:border-zinc-800 dark:bg-zinc-900">
              {hours.map((h) => (
                <div
                  key={h}
                  className="box-border pr-1 text-right text-[10px] text-slate-500 md:pr-2 md:text-[11px] dark:text-zinc-400"
                  style={{ height: pixelsPerHour }}
                >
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

              const handleDragOver = (ev: React.DragEvent) => {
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
                const dayStart = startOfDay(day);
                const newStart = new Date(dayStart.getTime() + startMin * 60000);
                const durationMs = +new Date(item.endAt) - +new Date(item.startAt);
                const newEnd = new Date(newStart.getTime() + durationMs);
                if (newEnd <= newStart) return;
                void onMoveEvent(id, newStart.toISOString(), newEnd.toISOString());
              };

              const openSlotAtClientY = (clientY: number, col: HTMLElement) => {
                const startMin = startMinutesFromColumnYForHourSlot(clientY, col, pixelsPerHour);
                const dayStart = startOfDay(day);
                const newStart = new Date(dayStart.getTime() + startMin * 60000);
                const newEnd = new Date(newStart.getTime() + SLOT_CLICK_DURATION_MIN * 60000);
                onSlotClick(newStart.toISOString(), newEnd.toISOString());
              };

              const handleSlotDoubleClick = (ev: React.MouseEvent) => {
                ev.preventDefault();
                const col = (ev.currentTarget as HTMLElement).closest("[data-day-column]") as HTMLElement | null;
                if (!col) return;
                openSlotAtClientY(ev.clientY, col);
              };

              const handleSlotPointerUp = (ev: React.PointerEvent) => {
                if (ev.pointerType !== "touch") return;
                const col = (ev.currentTarget as HTMLElement).closest("[data-day-column]") as HTMLElement | null;
                if (!col) return;
                const now = Date.now();
                const prev = lastSlotTapRef.current;
                const dist = prev
                  ? Math.hypot(ev.clientX - prev.x, ev.clientY - prev.y)
                  : DOUBLE_TAP_MAX_DIST_PX + 1;
                if (
                  prev &&
                  prev.key === key &&
                  now - prev.time < DOUBLE_TAP_MS &&
                  dist < DOUBLE_TAP_MAX_DIST_PX
                ) {
                  lastSlotTapRef.current = null;
                  openSlotAtClientY(ev.clientY, col);
                } else {
                  lastSlotTapRef.current = { time: now, x: ev.clientX, y: ev.clientY, key };
                }
              };

              return (
                <div
                  key={key}
                  data-day-column
                  className={`relative border-l border-slate-200 first:border-l-0 dark:border-zinc-800 ${
                    dropTargetKey === key ? "ring-2 ring-inset ring-blue-400/80 dark:ring-blue-500/60" : ""
                  }`}
                  style={{ minHeight: gridHeightPx }}
                  onDragOver={handleDragOver}
                  onDragLeave={(ev) => {
                    if (!ev.currentTarget.contains(ev.relatedTarget as Node)) {
                      setDropTargetKey(null);
                    }
                  }}
                  onDrop={performDrop}
                >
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
                    aria-label="Duplo clique ou duplo toque para criar compromisso de 30 minutos na hora cheia (ex.: 10:00 a 10:30)"
                    className="absolute inset-0 z-[2] cursor-cell touch-manipulation bg-transparent"
                    onDoubleClick={handleSlotDoubleClick}
                    onPointerUp={handleSlotPointerUp}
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
                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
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
                              className="flex h-5 min-w-[1.1rem] shrink-0 items-center justify-center rounded px-0.5 text-[9px] font-medium leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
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
                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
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
  const dayStart = startOfDay(day);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);

  const start = new Date(e.startAt);
  const end = new Date(e.endAt);
  const clipStart = start < dayStart ? dayStart : start;
  const clipEnd = end > dayEnd ? dayEnd : end;
  if (!(clipEnd > clipStart)) return null;

  const startMin = minutesSinceDayStart(day, clipStart);
  const endMin = minutesSinceDayStart(day, clipEnd);
  if (endMin <= startMin) return null;

  const topPx = (startMin / 60) * pixelsPerHour;
  const heightPx = Math.max(((endMin - startMin) / 60) * pixelsPerHour, 22);
  return { topPx, heightPx };
}

function eventsOverlapInDay(a: EventItem, b: EventItem, day: Date): boolean {
  const dayStart = startOfDay(day);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  const aStart = new Date(a.startAt);
  const aEnd = new Date(a.endAt);
  const bStart = new Date(b.startAt);
  const bEnd = new Date(b.endAt);
  const aLo = Math.max(aStart.getTime(), dayStart.getTime());
  const aHi = Math.min(aEnd.getTime(), dayEnd.getTime());
  const bLo = Math.max(bStart.getTime(), dayStart.getTime());
  const bHi = Math.min(bEnd.getTime(), dayEnd.getTime());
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
  members,
  submitLabel,
  action,
  initial,
  slotDefaults,
  onSubmitted,
  onDelete,
}: {
  companyId: string;
  members: Member[];
  submitLabel: string;
  action: (formData: FormData) => Promise<void>;
  initial?: EventItem;
  /** Preenchimento ao criar a partir de um clique na grade (30 min). */
  slotDefaults?: { startIso: string; endIso: string };
  onSubmitted: () => void;
  onDelete?: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const startRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLInputElement>(null);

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

    const start = new Date(`${startDate}T${startTime}`);
    const end = new Date(`${endDate}T${endTime}`);
    if (!Number.isFinite(+start)) return;
    if (!Number.isFinite(+end) || end <= start) {
      const fixedEnd = new Date(start);
      fixedEnd.setHours(fixedEnd.getHours() + 1);
      endDateInput.value = toDatePart(fixedEnd.toISOString());
      endTimeInput.value = toTimePart(fixedEnd.toISOString());
    }
  }

  return (
    <form
      action={async (formData) => {
        try {
          setError(null);
          const startDate = String(formData.get("startDate") ?? "");
          const startTime = String(formData.get("startTime") ?? "");
          const endDate = String(formData.get("endDate") ?? "");
          const endTime = String(formData.get("endTime") ?? "");
          formData.set("startAt", `${startDate}T${startTime}`);
          formData.set("endAt", `${endDate}T${endTime}`);
          await action(formData);
          onSubmitted();
        } catch (e) {
          setError(e instanceof Error ? e.message : "Não foi possível salvar o compromisso");
        }
      }}
      className="space-y-4"
    >
      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </p>
      )}
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="companyId" value={companyId} />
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
      <div>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">Colaborador</label>
        <select
          name="userId"
          defaultValue={initial?.userId ?? members[0]?.id}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
          required
        >
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex justify-between">
        <div>
          {onDelete && (
            <button type="button" onClick={onDelete} className="rounded-lg px-3 py-2 text-sm text-red-600">
              Excluir
            </button>
          )}
        </div>
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-zinc-900"
        >
          {submitLabel}
        </button>
      </div>
    </form>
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
      <select
        name={name}
        defaultValue={value}
        onChange={onChange}
        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
      >
        {timeOptions().map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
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

/** Botão "Novo compromisso": data de hoje para início e fim, 9h–10h (local). */
function defaultNewEventRangeForToday() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 0, 0, 0);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

function monthGridDays(d: Date) {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const start = startOfWeek(first);
  return Array.from({ length: 42 }).map((_, i) => addDays(start, i));
}
function keyDay(d: Date) {
  return d.toISOString().slice(0, 10);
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

function weekdayPt(d: Date) {
  return d.toLocaleDateString("pt-BR", { weekday: "short" });
}
function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
function toDateTimeLocal(iso: string) {
  const d = new Date(iso);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}`;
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

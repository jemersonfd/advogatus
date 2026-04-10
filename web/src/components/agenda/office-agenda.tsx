"use client";

import { Fragment, useMemo, useRef, useState } from "react";
import { format, addDays, startOfWeek, isSameDay, startOfMonth, endOfMonth, eachDayOfInterval } from "date-fns";
import { ptBR } from "date-fns/locale";
import { createAgendaEvent, deleteAgendaEvent, moveAgendaEvent, updateAgendaEvent } from "@/app/actions/agenda";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { agendaEventCardClasses, agendaEventMetaClasses, agendaEventTimeClasses, agendaEventTitleClasses } from "@/lib/agenda-event-colors";

type EventItem = {
  id: string;
  title: string;
  description: string | null;
  startAt: string;
  endAt: string;
  userName: string;
  userColorKey: string | null;
  companyId: string;
};

type ViewMode = "week" | "month";

export function OfficeAgenda({
  events,
  companyId,
}: {
  events: EventItem[];
  companyId: string;
}) {
  const [view, setView] = useState<ViewMode>("week");
  const [selectedDay, setSelectedDay] = useState(new Date());
  const [editing, setEditing] = useState<EventItem | null>(null);
  const [deleting, setDeleting] = useState<EventItem | null>(null);

  const weekDays = useMemo(() => {
    const first = startOfWeek(selectedDay, { locale: ptBR, weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => addDays(first, i));
  }, [selectedDay]);

  const monthDays = useMemo(() => {
    const start = startOfMonth(selectedDay);
    const end = endOfMonth(selectedDay);
    return eachDayOfInterval({ start, end });
  }, [selectedDay]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, EventItem[]>();
    for (const e of events) {
      const d = format(new Date(e.startAt), "yyyy-MM-dd");
      const list = map.get(d) ?? [];
      list.push(e);
      map.set(d, list);
    }
    for (const list of map.values()) list.sort((a, b) => +new Date(a.startAt) - +new Date(b.startAt));
    return map;
  }, [events]);

  return (
    <div className="mt-8">
      <div className="flex items-center gap-2">
        <button className={view === "week" ? "font-semibold" : ""} onClick={() => setView("week")}>Semana</button>
        <button className={view === "month" ? "font-semibold" : ""} onClick={() => setView("month")}>Mês</button>
      </div>

      {view === "week" ? (
        <div className="mt-4 grid gap-3 md:grid-cols-7">
          {weekDays.map((day) => {
            const dayEvents = eventsByDay.get(format(day, "yyyy-MM-dd")) ?? [];
            return (
              <div key={day.toISOString()} className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">{format(day, "EEE d", { locale: ptBR })}</div>
                <div className="space-y-2">
                  {dayEvents.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => setEditing(e)}
                      className={`block w-full rounded-lg border p-2 text-left ${agendaEventCardClasses(e.userColorKey)}`}
                    >
                      <div className="flex flex-col gap-1">
                        <span className={`text-[10px] font-medium ${agendaEventTimeClasses(e.userColorKey)}`}>
                          {format(new Date(e.startAt), "HH:mm")} – {format(new Date(e.endAt), "HH:mm")}
                        </span>
                        <span className={`block whitespace-normal break-words text-[11px] font-semibold leading-snug ${agendaEventTitleClasses(e.userColorKey)}`}>
                          {e.title}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-7 gap-2">
          {monthDays.map((day) => {
            const list = eventsByDay.get(format(day, "yyyy-MM-dd")) ?? [];
            return (
              <div key={day.toISOString()} className="min-h-24 rounded-2xl border border-slate-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="mb-2 text-sm font-medium">{format(day, "d")}</div>
                <div className="space-y-1">
                  {list.map((e) => (
                    <button key={e.id} type="button" onClick={() => setEditing(e)} className={`block w-full rounded-md border px-2 py-1 text-left ${agendaEventCardClasses(e.userColorKey)}`}>
                      <div className="flex flex-col gap-0.5">
                        <span className={`text-[10px] font-medium ${agendaEventTimeClasses(e.userColorKey)}`}>
                          {format(new Date(e.startAt), "HH:mm")} – {format(new Date(e.endAt), "HH:mm")}
                        </span>
                        <span className={`block whitespace-normal break-words text-[11px] font-semibold leading-snug ${agendaEventTitleClasses(e.userColorKey)}`}>
                          {e.title}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AppModal open={!!editing} onClose={() => setEditing(null)} title="Editar compromisso">
        <div />
      </AppModal>

      <ConfirmDeleteModal open={!!deleting} onCancel={() => setDeleting(null)} onConfirm={() => {}} description={deleting ? `Deseja excluir "${deleting.title}"?` : ""} />
    </div>
  );
}

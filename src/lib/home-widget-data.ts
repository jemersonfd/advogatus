import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";

export type AgendaEvent = {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
};

export type TaskColumnData = {
  status: string;
  label: string;
  count: number;
};

export type ProcessRiskData = {
  alto: number;
  medio: number;
  baixo: number;
  semRisco: number;
  total: number;
};

export type DeadlineItem = {
  id: string;
  title: string;
  dueDate: string;
};

export type ClientsData = {
  total: number;
  newThisMonth: number;
};

export type HomeWidgetData = {
  agenda: AgendaEvent[];
  tasks: TaskColumnData[];
  processes: ProcessRiskData;
  deadlines: DeadlineItem[];
  clients: ClientsData;
};

const EMPTY_DATA: HomeWidgetData = {
  agenda: [],
  tasks: [],
  processes: { alto: 0, medio: 0, baixo: 0, semRisco: 0, total: 0 },
  deadlines: [],
  clients: { total: 0, newThisMonth: 0 },
};

const DEFAULT_KANBAN_LABELS: Record<string, string> = {
  PLANNED: "Planejado",
  READY: "Pronto",
  IN_PROGRESS: "Em andamento",
  IN_REVIEW: "Em revisão",
  DONE: "Concluído",
};

const KANBAN_ORDER = ["PLANNED", "READY", "IN_PROGRESS", "IN_REVIEW", "DONE"];

function todayBRT() {
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  return {
    start: new Date(`${dateStr}T00:00:00-03:00`),
    end: new Date(`${dateStr}T23:59:59.999-03:00`),
    now,
  };
}

async function _fetchHomeWidgetData(
  userId: string,
  role: string,
  companyId: string | null,
): Promise<HomeWidgetData> {
  if (role !== ROLES.ADMIN && !companyId) return EMPTY_DATA;

  const companyFilter =
    role === ROLES.ADMIN && !companyId ? {} : { companyId: companyId! };

  const { start: todayStart, end: todayEnd, now } = todayBRT();
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const next30days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [agendaRaw, taskGroups, kanbanCols, processGroups, deadlinesRaw, totalClients, newClients] =
    await Promise.all([
      prisma.calendarEvent.findMany({
        where: {
          ...companyFilter,
          startAt: { gte: todayStart, lte: todayEnd },
          OR: [{ createdById: userId }, { invites: { some: { userId } } }],
        },
        orderBy: { startAt: "asc" },
        take: 5,
        select: { id: true, title: true, startAt: true, endAt: true },
      }),

      prisma.task.groupBy({
        by: ["status"],
        where: companyFilter,
        _count: { _all: true },
      }),

      companyId
        ? prisma.kanbanColumn.findMany({
            where: { companyId, hidden: false },
            select: { status: true, label: true },
          })
        : Promise.resolve([] as { status: string; label: string }[]),

      prisma.process.groupBy({
        by: ["risk"],
        where: { ...companyFilter, status: "ACTIVE" },
        _count: { _all: true },
      }),

      prisma.task.findMany({
        where: {
          ...companyFilter,
          dueDate: { gte: now, lte: next30days },
          status: { not: "DONE" },
        },
        orderBy: { dueDate: "asc" },
        take: 5,
        select: { id: true, title: true, dueDate: true },
      }),

      prisma.user.count({ where: { ...companyFilter, role: ROLES.CLIENT } }),

      prisma.user.count({
        where: { ...companyFilter, role: ROLES.CLIENT, createdAt: { gte: monthAgo } },
      }),
    ]);

  const labelMap = new Map(kanbanCols.map((c) => [c.status, c.label]));
  const taskCountMap = new Map(taskGroups.map((t) => [t.status, t._count._all]));
  const tasks: TaskColumnData[] = KANBAN_ORDER.map((status) => ({
    status,
    label: labelMap.get(status) ?? DEFAULT_KANBAN_LABELS[status] ?? status,
    count: taskCountMap.get(status) ?? 0,
  })).filter((c) => c.count > 0);

  const riskMap = new Map(processGroups.map((p) => [p.risk ?? "NULL", p._count._all]));
  const alto = (riskMap.get("MUITO_ALTO") ?? 0) + (riskMap.get("ALTO") ?? 0);
  const medio = riskMap.get("MEDIO") ?? 0;
  const baixo = (riskMap.get("BAIXO") ?? 0) + (riskMap.get("MUITO_BAIXO") ?? 0);
  const semRisco = riskMap.get("NULL") ?? 0;
  const total = alto + medio + baixo + semRisco;

  return {
    agenda: agendaRaw.map((e) => ({
      id: e.id,
      title: e.title,
      startAt: e.startAt.toISOString(),
      endAt: e.endAt.toISOString(),
    })),
    tasks,
    processes: { alto, medio, baixo, semRisco, total },
    deadlines: deadlinesRaw
      .filter((d) => d.dueDate !== null)
      .map((d) => ({
        id: d.id,
        title: d.title,
        dueDate: d.dueDate!.toISOString(),
      })),
    clients: { total: totalClients, newThisMonth: newClients },
  };
}

const _cachedFetch = unstable_cache(_fetchHomeWidgetData, ["home-widget-data"], {
  revalidate: 30,
});

export async function getHomeWidgetData(session: {
  user: { id: string; role: string; companyId?: string | null };
}): Promise<HomeWidgetData> {
  const { id: userId, role, companyId = null } = session.user;
  if (role !== ROLES.ADMIN && !companyId) return EMPTY_DATA;
  return _cachedFetch(userId, role, companyId);
}

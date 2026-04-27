import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { KanbanBoard, TaskItem } from "@/components/kanban/kanban-board";
import type { ColumnSetting } from "@/components/kanban/kanban-types";
import { AdminCompanySelector } from "@/components/kanban/admin-company-selector";
import { SharePanel } from "@/components/kanban/share-panel";
import { redirect } from "next/navigation";

async function fetchColumnSettings(companyId: string): Promise<ColumnSetting[]> {
  const rows = await prisma.kanbanColumn.findMany({ where: { companyId } });
  return rows.map((r) => ({
    status: r.status as ColumnSetting["status"],
    label: r.label,
    hidden: r.hidden,
  }));
}

export default async function TarefasPage({
  searchParams,
}: {
  searchParams: Promise<{ company?: string }>;
}) {
  const session = await requireSession();
  const { role, id: userId, companyId: userCompanyId } = session.user;

  if (role === ROLES.CLIENT) redirect("/dashboard");

  const isAdmin = role === ROLES.ADMIN;
  const isManagerOrAdmin = role === ROLES.ADMIN || role === ROLES.MANAGER;
  const isUser = role === ROLES.USER;
  const canEdit = isManagerOrAdmin || isUser;
  const limitToOwn = isUser;

  const { company: companyParam } = await searchParams;

  let companyId: string | null = userCompanyId ?? null;

  if (isAdmin) {
    const companies = await prisma.company.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
    if (companies.length === 0) {
      return (
        <div className="mx-auto max-w-5xl">
          <p className="text-sm text-slate-600">Nenhum escritório cadastrado ainda.</p>
        </div>
      );
    }
    const requested = companies.find((c) => c.id === companyParam);
    const active = requested ?? companies[0];
    companyId = active.id;

    const [company, members, rawTasks, columnSettings] = await Promise.all([
      prisma.company.findUnique({ where: { id: active.id }, select: { shareToken: true } }),
      prisma.user.findMany({
        where: { companyId: active.id, role: { not: ROLES.CLIENT } },
        select: { id: true, name: true, agendaColor: true },
        orderBy: { name: "asc" },
      }),
      prisma.task.findMany({
        where: { companyId: active.id },
        include: {
          assignees: { include: { user: { select: { id: true, name: true, agendaColor: true } } } },
          createdBy: { select: { id: true, name: true, agendaColor: true } },
        },
        orderBy: { sortOrder: "asc" },
      }),
      fetchColumnSettings(active.id),
    ]);

    const tasks: TaskItem[] = rawTasks.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      status: t.status as TaskItem["status"],
      priority: t.priority as TaskItem["priority"],
      dueDate: t.dueDate ? t.dueDate.toISOString() : null,
      companyId: t.companyId,
      assignees: t.assignees.map((a) => ({ userId: a.userId, userName: a.user.name, agendaColor: a.user.agendaColor })),
      createdBy: t.createdBy ? { userId: t.createdBy.id, userName: t.createdBy.name, agendaColor: t.createdBy.agendaColor } : null,
    }));

    return (
      <div className="mx-auto max-w-full space-y-4">
        <AdminCompanySelector companies={companies} activeId={active.id} />
        <SharePanel key={active.id} companyId={active.id} initialToken={company?.shareToken ?? null} />
        <KanbanBoard
          companyId={active.id}
          members={members}
          tasks={tasks}
          canEdit={canEdit}
          canDeleteAny={isAdmin}
          currentUserId={userId}
          limitToOwn={limitToOwn}
          columnSettings={columnSettings}
        />
      </div>
    );
  }

  // Manager / User — scoped to their own company
  if (!companyId) {
    return (
      <div className="mx-auto max-w-5xl">
        <p className="text-sm text-slate-600">Sua conta não está vinculada a um escritório.</p>
      </div>
    );
  }

  const [company, members, rawTasks, columnSettings] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { shareToken: true } }),
    prisma.user.findMany({
      where: { companyId, role: { not: ROLES.CLIENT } },
      select: { id: true, name: true, agendaColor: true },
      orderBy: { name: "asc" },
    }),
    prisma.task.findMany({
      where: { companyId },
      include: {
        assignees: { include: { user: { select: { id: true, name: true, agendaColor: true } } } },
        createdBy: { select: { id: true, name: true, agendaColor: true } },
      },
      orderBy: { sortOrder: "asc" },
    }),
    fetchColumnSettings(companyId),
  ]);

  const tasks: TaskItem[] = rawTasks.map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status as TaskItem["status"],
    priority: t.priority as TaskItem["priority"],
    dueDate: t.dueDate ? t.dueDate.toISOString() : null,
    companyId: t.companyId,
    assignees: t.assignees.map((a) => ({ userId: a.userId, userName: a.user.name, agendaColor: a.user.agendaColor })),
    createdBy: t.createdBy ? { userId: t.createdBy.id, userName: t.createdBy.name, agendaColor: t.createdBy.agendaColor } : null,
  }));

  return (
    <div className="mx-auto max-w-full space-y-4">
      {isManagerOrAdmin && (
        <SharePanel companyId={companyId} initialToken={company?.shareToken ?? null} />
      )}
      <KanbanBoard
        companyId={companyId}
        members={members}
        tasks={tasks}
        canEdit={canEdit}
        canDeleteAny={isAdmin}
        currentUserId={userId}
        limitToOwn={limitToOwn}
        columnSettings={columnSettings}
      />
    </div>
  );
}

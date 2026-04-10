import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { KanbanBoard, TaskItem } from "@/components/kanban/kanban-board";
import { AdminCompanySelector } from "@/components/kanban/admin-company-selector";
import { redirect } from "next/navigation";

export default async function TarefasPage({
  searchParams,
}: {
  searchParams: Promise<{ company?: string }>;
}) {
  const session = await requireSession();
  const { role, id: userId, companyId: userCompanyId } = session.user;

  if (role === ROLES.CLIENT) redirect("/dashboard");

  const isAdmin = role === ROLES.ADMIN;
  const canEdit = role === ROLES.ADMIN || role === ROLES.MANAGER;

  const { company: companyParam } = await searchParams;

  let companyId: string | null = userCompanyId ?? null;

  if (isAdmin) {
    // Admin can browse any company via ?company=<id>
    const companies = await prisma.company.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
    if (companies.length === 0) {
      return (
        <div className="mx-auto max-w-5xl">
          <p className="text-sm text-slate-600">Nenhum escritório cadastrado ainda.</p>
        </div>
      );
    }
    // Validate that the requested company exists; fall back to first
    const requested = companies.find((c) => c.id === companyParam);
    const active = requested ?? companies[0];
    companyId = active.id;

    const [members, rawTasks] = await Promise.all([
      prisma.user.findMany({
        where: { companyId: active.id, role: { not: ROLES.CLIENT } },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.task.findMany({
        where: { companyId: active.id },
        include: { assignees: { include: { user: { select: { id: true, name: true } } } } },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const tasks: TaskItem[] = rawTasks.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      status: t.status as TaskItem["status"],
      priority: t.priority as TaskItem["priority"],
      dueDate: t.dueDate ? t.dueDate.toISOString() : null,
      companyId: t.companyId,
      assignees: t.assignees.map((a) => ({ userId: a.userId, userName: a.user.name })),
    }));

    return (
      <div className="mx-auto max-w-full space-y-4">
        <AdminCompanySelector companies={companies} activeId={active.id} />
        <KanbanBoard
          companyId={active.id}
          members={members}
          tasks={tasks}
          canEdit={canEdit}
          currentUserId={userId}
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

  const [members, rawTasks] = await Promise.all([
    prisma.user.findMany({
      where: { companyId, role: { not: ROLES.CLIENT } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.task.findMany({
      where: { companyId },
      include: { assignees: { include: { user: { select: { id: true, name: true } } } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const tasks: TaskItem[] = rawTasks.map((t) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status as TaskItem["status"],
    priority: t.priority as TaskItem["priority"],
    dueDate: t.dueDate ? t.dueDate.toISOString() : null,
    companyId: t.companyId,
    assignees: t.assignees.map((a) => ({ userId: a.userId, userName: a.user.name })),
  }));

  return (
    <div className="mx-auto max-w-full">
      <KanbanBoard
        companyId={companyId}
        members={members}
        tasks={tasks}
        canEdit={canEdit}
        currentUserId={userId}
      />
    </div>
  );
}

import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { KanbanBoard, TaskItem } from "@/components/kanban/kanban-board";
import { redirect } from "next/navigation";

export default async function TarefasPage() {
  const session = await requireSession();
  const { role, id: userId, companyId: userCompanyId } = session.user;

  if (role === ROLES.CLIENT) redirect("/dashboard");

  const isAdmin = role === ROLES.ADMIN;
  const canEdit = role === ROLES.ADMIN || role === ROLES.MANAGER;

  let companyId = userCompanyId;
  if (isAdmin && !companyId) {
    const first = await prisma.company.findFirst({ orderBy: { createdAt: "asc" } });
    companyId = first?.id ?? null;
  }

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
      include: {
        assignees: {
          include: { user: { select: { id: true, name: true } } },
        },
      },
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

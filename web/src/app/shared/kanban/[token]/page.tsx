import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { KanbanBoard, TaskItem } from "@/components/kanban/kanban-board";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function PublicKanbanPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const company = await prisma.company.findUnique({
    where: { shareToken: token },
    select: { id: true, name: true },
  });

  if (!company) notFound();

  const [members, rawTasks] = await Promise.all([
    prisma.user.findMany({
      where: { companyId: company.id, role: { not: ROLES.CLIENT } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.task.findMany({
      where: { companyId: company.id },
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
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="border-b border-white/10 px-6 py-4 shadow-sm" style={{ background: "linear-gradient(160deg, #0d1f32 0%, #0a2540 100%)" }}>
        <div className="mx-auto flex max-w-7xl items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-white shadow-sm">
            <ScaleIcon />
          </div>
          <div>
            <p className="text-sm font-bold tracking-wide text-white">{company.name}</p>
            <p className="text-[10px] font-medium uppercase tracking-widest text-white/50">
              Quadro de tarefas · somente leitura
            </p>
          </div>
        </div>
      </header>

      {/* Board */}
      <main className="mx-auto max-w-full p-4 md:p-8">
        <KanbanBoard
          companyId={company.id}
          members={members}
          tasks={tasks}
          canEdit={false}
          currentUserId=""
          readOnly
        />
      </main>
    </div>
  );
}

function ScaleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v18" />
      <path d="M8 7H3l3 7c0 1.66 1.34 3 3 3s3-1.34 3-3L9 7h-1z" />
      <path d="M16 7h-1l-3 7c0 1.66 1.34 3 3 3s3-1.34 3-3L15 7h1z" />
      <path d="M5 21h14" />
    </svg>
  );
}

"use client";

import { createTask, deleteTask, reorderTask, updateTask } from "@/app/actions/tasks";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { KanbanColumnsModal } from "@/components/kanban/kanban-columns-modal";
import { agendaChipClasses } from "@/lib/agenda-user-colors";
import { useRouter } from "next/navigation";
import { Fragment, useRef, useState } from "react";

import type { TaskStatus, TaskPriority, ColumnSetting } from "@/components/kanban/kanban-types";
import { DEFAULT_COLUMNS } from "@/components/kanban/kanban-types";

/* ─── Types ───────────────────────────────────────────────────── */

export type TaskItem = {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  companyId: string;
  assignees: { userId: string; userName: string; agendaColor?: string | null }[];
  createdBy?: { userId: string; userName: string; agendaColor?: string | null } | null;
};

export type Member = { id: string; name: string; agendaColor?: string | null };

function buildActiveColumns(settings?: ColumnSetting[]) {
  if (!settings || settings.length === 0) return DEFAULT_COLUMNS;
  return DEFAULT_COLUMNS
    .map((col) => {
      const s = settings.find((x) => x.status === col.key);
      if (!s) return col;
      return { ...col, label: s.label || col.label };
    })
    .filter((col) => {
      const s = settings.find((x) => x.status === col.key);
      return !s?.hidden;
    });
}

const PRIORITY_BADGE: Record<TaskPriority, { label: string; cls: string }> = {
  LOW:    { label: "Baixa",  cls: "bg-slate-100 text-slate-500" },
  MEDIUM: { label: "Média",  cls: "bg-amber-100 text-amber-700" },
  HIGH:   { label: "Alta",   cls: "bg-red-100 text-red-600" },
};

/* ─── Avatar helpers ──────────────────────────────────────────── */

const AVATAR_COLORS = [
  "bg-blue-100 text-blue-700",
  "bg-emerald-100 text-emerald-700",
  "bg-violet-100 text-violet-700",
  "bg-rose-100 text-rose-700",
  "bg-amber-100 text-amber-700",
  "bg-cyan-100 text-cyan-700",
];

function avatarColor(userId: string) {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) & 0xffff;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function initials(name: string) {
  return name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

/* ─── Drop target type ────────────────────────────────────────── */

type DropTarget = { cardId: string; position: "before" | "after" } | null;

/* ─── Main component ──────────────────────────────────────────── */

export function KanbanBoard({
  companyId,
  members,
  tasks: initialTasks,
  canEdit,
  canDeleteAny = false,
  currentUserId,
  limitToOwn = false,
  readOnly = false,
  columnSettings,
}: {
  companyId: string;
  members: Member[];
  tasks: TaskItem[];
  canEdit: boolean;
  canDeleteAny?: boolean;
  currentUserId: string;
  limitToOwn?: boolean;
  readOnly?: boolean;
  columnSettings?: ColumnSetting[];
}) {
  const activeColumns = buildActiveColumns(columnSettings);
  const router = useRouter();
  const [openCreate, setOpenCreate] = useState(false);
  const [createInColumn, setCreateInColumn] = useState<TaskStatus | null>(null);
  const [editing, setEditing] = useState<TaskItem | null>(null);
  const [viewing, setViewing] = useState<TaskItem | null>(null);
  const [deleting, setDeleting] = useState<TaskItem | null>(null);
  const [filterUserId, setFilterUserId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [mobileCol, setMobileCol] = useState<TaskStatus>(
    activeColumns[0]?.key ?? "PLANNED"
  );
  const [openColSettings, setOpenColSettings] = useState(false);
  const draggingId = useRef<string | null>(null);

  const effectiveMobileCol: TaskStatus = activeColumns.some((c) => c.key === mobileCol)
    ? mobileCol
    : (activeColumns[0]?.key ?? ("PLANNED" as TaskStatus));

  function openCreateModal(colStatus?: TaskStatus) {
    setCreateInColumn(colStatus ?? null);
    setOpenCreate(true);
  }

  function closeCreateModal() {
    setOpenCreate(false);
    setCreateInColumn(null);
  }

  const tasks = filterUserId
    ? initialTasks.filter((t) => t.assignees.some((a) => a.userId === filterUserId))
    : initialTasks;

  /* ── Move to column end ── */
  async function handleStatusChange(id: string, status: TaskStatus) {
    if (readOnly) return;
    setStatusError(null);
    const colTasks = initialTasks.filter((t) => t.status === status && t.id !== id);
    const afterTaskId = colTasks.length > 0 ? colTasks[colTasks.length - 1].id : null;
    await callReorder(id, status, afterTaskId);
  }

  /* ── Drag & Drop ── */
  function onDragStart(id: string) {
    if (readOnly) return;
    draggingId.current = id;
    setDraggingTaskId(id);
  }

  function onDragEnd() {
    draggingId.current = null;
    setDraggingTaskId(null);
    setDragOverCol(null);
    setDropTarget(null);
  }

  async function onDrop(colStatus: TaskStatus) {
    if (readOnly) return;
    const id = draggingId.current;
    const currentDropTarget = dropTarget;

    draggingId.current = null;
    setDragOverCol(null);
    setDropTarget(null);

    if (!id) return;

    const colTasksSorted = initialTasks.filter((t) => t.status === colStatus && t.id !== id);
    let afterTaskId: string | null = null;

    if (currentDropTarget && currentDropTarget.cardId !== id) {
      if (currentDropTarget.position === "after") {
        afterTaskId = currentDropTarget.cardId;
      } else {
        const idx = colTasksSorted.findIndex((t) => t.id === currentDropTarget.cardId);
        afterTaskId = idx > 0 ? colTasksSorted[idx - 1].id : null;
      }
    } else {
      afterTaskId = colTasksSorted.length > 0 ? colTasksSorted[colTasksSorted.length - 1].id : null;
    }

    await callReorder(id, colStatus, afterTaskId);
  }

  async function callReorder(taskId: string, newStatus: TaskStatus, afterTaskId: string | null) {
    setStatusError(null);
    const fd = new FormData();
    fd.set("taskId", taskId);
    fd.set("newStatus", newStatus);
    if (afterTaskId) fd.set("afterTaskId", afterTaskId);
    try {
      await reorderTask(fd);
      router.refresh();
    } catch (e) {
      setStatusError(e instanceof Error ? e.message : "Não foi possível mover a atividade");
    }
  }

  const isAdmin = canEdit && !readOnly;

  function sortPlanned(list: TaskItem[]): TaskItem[] {
    return [...list].sort((a, b) => {
      if (!a.dueDate && !b.dueDate) return 0;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    });
  }

  const rawMobileColTasks = tasks.filter((t) => t.status === effectiveMobileCol);
  const mobileColTasks = effectiveMobileCol === "PLANNED" ? sortPlanned(rawMobileColTasks) : rawMobileColTasks;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 dark:border-darkline bg-white dark:bg-darkbg shadow-sm">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-slate-100 dark:border-darkline px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Tarefas</h2>
          <p className="mt-0.5 text-sm text-slate-400 dark:text-slate-500">
            {initialTasks.length} {initialTasks.length === 1 ? "atividade" : "atividades"} no quadro
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setOpenColSettings(true)}
              title="Configurar colunas"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-darkline bg-white dark:bg-darkpanel text-slate-400 dark:text-slate-500 shadow-sm transition hover:border-brand/40 hover:text-brand"
            >
              <GearIcon />
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
            >
              <PlusIcon />
              <span className="hidden sm:inline">Nova atividade</span>
              <span className="sm:hidden">Nova</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap gap-2 border-b border-slate-100 dark:border-darkline px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={() => setFilterUserId(null)}
          className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
            filterUserId === null
              ? "bg-brand text-white"
              : "bg-slate-100 dark:bg-darkpanel text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-darkline"
          }`}
        >
          Todos
        </button>
        {members.map((m) => {
          const isActive = m.id === filterUserId;
          const cls = agendaChipClasses(m.agendaColor, isActive);
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setFilterUserId(isActive ? null : m.id)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${cls.chip}`}
            >
              <span className={`flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold ${cls.dot}`}>
                {initials(m.name).charAt(0)}
              </span>
              {m.name.split(" ")[0]}
            </button>
          );
        })}
      </div>

      {/* Status-change error banner */}
      {statusError && (
        <div className="flex items-center justify-between border-b border-red-200 bg-red-50 px-6 py-2">
          <p className="text-sm text-red-700">{statusError}</p>
          <button
            type="button"
            onClick={() => setStatusError(null)}
            className="ml-4 text-red-400 hover:text-red-600"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>
      )}

      {/* ── Mobile kanban (< md) ── */}
      <div className="md:hidden">
        {/* Column tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-100 dark:border-darkline px-3 py-2">
          {activeColumns.map((col) => {
            const count = tasks.filter((t) => t.status === col.key).length;
            const isActive = effectiveMobileCol === col.key;
            return (
              <button
                key={col.key}
                type="button"
                onClick={() => setMobileCol(col.key)}
                className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? "bg-white dark:bg-darkpanel shadow-sm ring-1 ring-slate-200 dark:ring-darkline text-slate-800 dark:text-slate-100"
                    : "text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-darkpanel"
                }`}
              >
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${col.color}`}>{col.label}</span>
                <span className="rounded-full bg-slate-100 dark:bg-darkline px-1.5 py-0.5 text-[10px] font-bold text-slate-500 dark:text-slate-400">{count}</span>
              </button>
            );
          })}
        </div>

        {/* Active column cards */}
        <div className="flex flex-col gap-2 p-4">
          {mobileColTasks.length === 0 && (
            <div className="flex flex-col items-center gap-1 rounded-xl border-2 border-dashed border-slate-200 dark:border-darkline py-10 text-center">
              <KanbanEmptyIcon />
              <p className="text-xs text-slate-400 dark:text-slate-500">Nenhuma atividade nesta coluna</p>
            </div>
          )}
          {mobileColTasks.map((task) => {
            const isOwnCard = !readOnly && task.assignees.some((a) => a.userId === currentUserId);
            const cardCanEdit = limitToOwn ? isOwnCard : isAdmin;
            const cardCanDelete = limitToOwn ? isOwnCard : (canDeleteAny || (!readOnly && isAdmin && isOwnCard));
            return (
              <TaskCard
                key={task.id}
                task={task}
                canEdit={cardCanEdit}
                canDelete={cardCanDelete}
                isOwnCard={isOwnCard}
                onEdit={() => setEditing(task)}
                onView={() => setViewing(task)}
                onDelete={() => setDeleting(task)}
                onDragStart={() => {}}
                onDragEnd={() => {}}
                onStatusChange={(newStatus) => handleStatusChange(task.id, newStatus)}
                columns={activeColumns}
                mobileView
              />
            );
          })}
          {isAdmin && (
            <button
              type="button"
              onClick={() => openCreateModal(effectiveMobileCol)}
              className="mt-1 flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 dark:border-darkline py-3 text-xs font-semibold text-slate-400 dark:text-slate-500 transition hover:border-brand/40 hover:text-brand"
            >
              <PlusIcon />
              Nova atividade &mdash; {activeColumns.find((c) => c.key === effectiveMobileCol)?.label ?? effectiveMobileCol}
            </button>
          )}
        </div>
      </div>

      {/* ── Desktop kanban board (md+) ── */}
      <div className="hidden overflow-x-auto p-4 [-webkit-overflow-scrolling:touch] md:block">
        <div className="flex min-w-max gap-4">
          {activeColumns.map((col) => {
            const rawColTasks = tasks.filter((t) => t.status === col.key);
            const colTasks = col.key === "PLANNED" ? sortPlanned(rawColTasks) : rawColTasks;
            const isOver = dragOverCol === col.key;
            return (
              <div
                key={col.key}
                className={`flex w-72 flex-col rounded-xl border transition-colors ${
                  isOver ? "border-brand/40 bg-brand-50/40 dark:bg-brand/10" : "border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel"
                }`}
                onDragOver={readOnly ? undefined : (e) => {
                  e.preventDefault();
                  setDragOverCol(col.key);
                }}
                onDragLeave={readOnly ? undefined : () => {
                  setDragOverCol(null);
                  setDropTarget(null);
                }}
                onDrop={readOnly ? undefined : () => onDrop(col.key)}
              >
                {/* Column header */}
                <div className="flex items-center justify-between rounded-t-xl px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${col.color}`}>
                      {col.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-white dark:bg-darkline px-2 py-0.5 text-xs font-bold text-slate-500 dark:text-slate-300 shadow-sm ring-1 ring-slate-200 dark:ring-darkline">
                      {colTasks.length}
                    </span>
                    {isAdmin && (
                      <button
                        type="button"
                        title={`Nova atividade em "${col.label}"`}
                        onClick={() => openCreateModal(col.key)}
                        className="flex h-6 w-6 items-center justify-center rounded-full bg-white dark:bg-darkline text-slate-400 dark:text-slate-400 shadow-sm ring-1 ring-slate-200 dark:ring-darkline transition hover:bg-brand hover:text-white hover:ring-brand"
                      >
                        <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
                          <path d="M12 5v14M5 12h14" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>

                {/* Cards */}
                <div className="flex flex-col gap-2 px-3 pb-4">
                  {colTasks.length === 0 && (
                    <div className="flex flex-col items-center gap-1 rounded-lg border-2 border-dashed border-slate-200 dark:border-darkline py-8 text-center">
                      <KanbanEmptyIcon />
                      <p className="text-xs text-slate-400 dark:text-slate-500">Nenhuma atividade</p>
                    </div>
                  )}
                  {colTasks.map((task) => {
                    const isDragging = draggingTaskId === task.id;
                    const showBefore =
                      !readOnly &&
                      !isDragging &&
                      dropTarget?.cardId === task.id &&
                      dropTarget.position === "before";
                    const showAfter =
                      !readOnly &&
                      !isDragging &&
                      dropTarget?.cardId === task.id &&
                      dropTarget.position === "after";

                    return (
                      <Fragment key={task.id}>
                        {showBefore && (
                          <div className="mx-1 h-0.5 rounded-full bg-brand opacity-70" />
                        )}
                        <div
                          onDragOver={readOnly ? undefined : (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (draggingId.current === task.id) return;
                            const rect = e.currentTarget.getBoundingClientRect();
                            const position = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
                            setDropTarget((prev) =>
                              prev?.cardId === task.id && prev.position === position ? prev : { cardId: task.id, position }
                            );
                            setDragOverCol(col.key);
                          }}
                          onDragLeave={() => {
                            setDropTarget((prev) => (prev?.cardId === task.id ? null : prev));
                          }}
                        >
                          <TaskCard
                            task={task}
                            canEdit={limitToOwn ? !readOnly && task.assignees.some((a) => a.userId === currentUserId) : isAdmin}
                            canDelete={limitToOwn ? !readOnly && task.assignees.some((a) => a.userId === currentUserId) : (canDeleteAny || (!readOnly && isAdmin && task.assignees.some((a) => a.userId === currentUserId)))}
                            isOwnCard={!readOnly && task.assignees.some((a) => a.userId === currentUserId)}
                            onEdit={() => setEditing(task)}
                            onView={() => setViewing(task)}
                            onDelete={() => setDeleting(task)}
                            onDragStart={() => onDragStart(task.id)}
                            onDragEnd={onDragEnd}
                            onStatusChange={(newStatus) => handleStatusChange(task.id, newStatus)}
                            columns={activeColumns}
                          />
                        </div>
                        {showAfter && (
                          <div className="mx-1 h-0.5 rounded-full bg-brand opacity-70" />
                        )}
                      </Fragment>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modals */}
      <AppModal
        open={openCreate}
        onClose={closeCreateModal}
        title={createInColumn ? `Nova atividade — ${activeColumns.find((c) => c.key === createInColumn)?.label ?? createInColumn}` : "Nova atividade"}
      >
        <TaskForm
          companyId={companyId}
          members={members}
          submitLabel="Criar"
          action={createTask}
          initialStatus={createInColumn ?? undefined}
          lockedUserId={currentUserId}
          onSubmitted={() => { closeCreateModal(); router.refresh(); }}
        />
      </AppModal>

      <AppModal open={!!editing} onClose={() => setEditing(null)} title="Editar atividade">
        {editing && (
          <TaskForm
            companyId={companyId}
            members={members}
            submitLabel="Salvar"
            action={updateTask}
            initial={editing}
            onSubmitted={() => { setEditing(null); router.refresh(); }}
          />
        )}
      </AppModal>

      <AppModal open={!!viewing} onClose={() => setViewing(null)} title="Detalhes da atividade">
        {viewing && (() => {
          const pri = PRIORITY_BADGE[viewing.priority];
          const col = activeColumns.find((c) => c.key === viewing.status);
          return (
            <div className="space-y-4 py-1 text-sm text-slate-700 dark:text-slate-300">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500 mb-1">Título</p>
                <p className="font-semibold text-slate-800 dark:text-slate-100">{viewing.title}</p>
              </div>
              {viewing.description && (
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500 mb-1">Descrição</p>
                  <p className="whitespace-pre-wrap text-slate-600 dark:text-slate-400">{viewing.description}</p>
                </div>
              )}
              <div className="flex flex-wrap gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500 mb-1">Prioridade</p>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${pri.cls}`}>{pri.label}</span>
                </div>
                {col && (
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500 mb-1">Status</p>
                    <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${col.color}`}>{col.label}</span>
                  </div>
                )}
                {viewing.dueDate && (
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500 mb-1">Vencimento</p>
                    <p>{new Date(viewing.dueDate).toLocaleDateString("pt-BR", { timeZone: "UTC" })}</p>
                  </div>
                )}
              </div>
              {(() => {
                const people = viewing.assignees.length > 0
                  ? viewing.assignees
                  : viewing.createdBy ? [viewing.createdBy] : [];
                if (people.length === 0) return null;
                return (
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500 mb-2">Responsáveis</p>
                    <div className="flex flex-wrap gap-2">
                      {people.map((a) => (
                        <div key={a.userId} className="flex items-center gap-1.5">
                          <div className={`flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-bold ring-2 ring-white ${agendaChipClasses(a.agendaColor, false).dot}`}>
                            {initials(a.userName)}
                          </div>
                          <span className="text-xs text-slate-600">{a.userName}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          );
        })()}
      </AppModal>

      <ConfirmDeleteModal
        open={!!deleting}
        description={deleting ? `Deseja excluir "${deleting.title}"? Esta ação não pode ser desfeita.` : ""}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          const fd = new FormData();
          fd.set("id", deleting.id);
          await deleteTask(fd);
          setDeleting(null);
          router.refresh();
        }}
      />

      {openColSettings && (
        <KanbanColumnsModal
          key={companyId}
          onClose={() => setOpenColSettings(false)}
          companyId={companyId}
          columnSettings={columnSettings ?? []}
          taskCounts={Object.fromEntries(
            DEFAULT_COLUMNS.map((c) => [c.key, initialTasks.filter((t) => t.status === c.key).length])
          )}
          onSaved={() => { setOpenColSettings(false); router.refresh(); }}
        />
      )}
    </section>
  );
}

/* ─── Task Card ───────────────────────────────────────────────── */

function TaskCard({
  task,
  canEdit,
  canDelete,
  isOwnCard,
  onEdit,
  onView,
  onDelete,
  onDragStart,
  onDragEnd,
  onStatusChange,
  columns,
  mobileView = false,
}: {
  task: TaskItem;
  canEdit: boolean;
  canDelete: boolean;
  isOwnCard: boolean;
  onEdit: () => void;
  onView: () => void;
  onDelete: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onStatusChange: (s: TaskStatus) => void;
  columns: typeof DEFAULT_COLUMNS;
  mobileView?: boolean;
}) {
  const [showMove, setShowMove] = useState(false);
  const canMove = canEdit || isOwnCard;
  const viewOnly = !canEdit && !isOwnCard;
  const pri = PRIORITY_BADGE[task.priority];

  return (
    <div
      draggable={canMove && !mobileView}
      onDragStart={mobileView ? undefined : onDragStart}
      onDragEnd={mobileView ? undefined : onDragEnd}
      className={`group relative rounded-xl border border-slate-200 dark:border-darkline bg-white dark:bg-darkbg p-3.5 shadow-sm transition-shadow hover:shadow-md ${
        canMove && !mobileView ? "cursor-grab active:cursor-grabbing" : ""
      }`}
    >
      {/* Priority badge + actions */}
      <div className="mb-2 flex items-center justify-between gap-1">
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${pri.cls}`}>
          {pri.label}
        </span>
        <div className={`flex items-center gap-0.5 transition-opacity ${
          mobileView ? "opacity-100" : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
        }`}>
          {viewOnly && (
            <button
              type="button"
              onClick={onView}
              title="Ver detalhes"
              className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 dark:hover:bg-darkpanel hover:text-brand"
            >
              <EyeIcon />
            </button>
          )}
          {canMove && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowMove((v) => !v)}
                title="Mover"
                className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 dark:hover:bg-darkpanel hover:text-brand"
              >
                <MoveIcon />
              </button>
              {showMove && (
                <div className="absolute right-0 top-7 z-20 w-52 rounded-xl border border-slate-200 dark:border-darkline bg-white dark:bg-darkpanel py-1 shadow-lg">
                  {columns
                    .filter((c) => c.key !== task.status)
                    .map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-darkline"
                        onClick={() => { setShowMove(false); onStatusChange(c.key); }}
                      >
                        <span className={`rounded px-1.5 py-0.5 ${c.color}`}>{c.label}</span>
                      </button>
                    ))}
                </div>
              )}
            </div>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={onEdit}
              title="Editar"
              className="rounded-md p-1 text-slate-400 transition hover:bg-brand-50 hover:text-brand"
            >
              <EditIcon />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={onDelete}
              title="Excluir"
              className="rounded-md p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-500"
            >
              <TrashIcon />
            </button>
          )}
        </div>
      </div>

      {/* Title */}
      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-snug">{task.title}</p>

      {/* Description */}
      {task.description && (
        <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{task.description}</p>
      )}

      {/* Due date */}
      {task.dueDate && (() => {
        const due = new Date(task.dueDate);
        const todayUtc = new Date(new Date().toISOString().split("T")[0] + "T00:00:00.000Z");
        const diffDays = Math.floor((due.getTime() - todayUtc.getTime()) / 86_400_000);
        const isDone = task.status === "DONE";
        const isOverdue = !isDone && diffDays < 0;
        const isFuture = !isDone && diffDays >= 0;
        const daysLabel = diffDays === 0 ? "Hoje" : diffDays === 1 ? "Em 1 dia" : `Em ${diffDays} dias`;
        const futureColor = diffDays > 5
          ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
          : "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400";
        return (
          <div className="mt-2 flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500">
            <CalendarSmIcon />
            <span>{due.toLocaleDateString("pt-BR", { timeZone: "UTC" })}</span>
            {isOverdue && (
              <span className="rounded px-1 py-0.5 text-[10px] font-semibold bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400">
                Vencida
              </span>
            )}
            {isFuture && (
              <span className={`rounded px-1 py-0.5 text-[10px] font-semibold ${futureColor}`}>
                {daysLabel}
              </span>
            )}
          </div>
        );
      })()}

      {/* Assignees (fallback to createdBy when no assignees) */}
      {(() => {
        const people = task.assignees.length > 0
          ? task.assignees
          : task.createdBy ? [task.createdBy] : [];
        if (people.length === 0) return null;
        return (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {people.map((a) => {
              const cls = agendaChipClasses(a.agendaColor, false);
              return (
                <div
                  key={a.userId}
                  className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${cls.chip}`}
                >
                  <span className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-[7px] font-bold ${cls.dot}`}>
                    {initials(a.userName).charAt(0)}
                  </span>
                  {a.userName.split(" ")[0]}
                </div>
              );
            })}
          </div>
        );
      })()}
    </div>
  );
}

/* ─── Task Form ───────────────────────────────────────────────── */

function TaskForm({
  companyId,
  members,
  submitLabel,
  action,
  initial,
  initialStatus,
  lockedUserId,
  onSubmitted,
}: {
  companyId: string;
  members: Member[];
  submitLabel: string;
  action: (fd: FormData) => Promise<void>;
  initial?: TaskItem;
  initialStatus?: TaskStatus;
  lockedUserId?: string;
  onSubmitted: () => void;
}) {
  const defaultAssignees = initial
    ? initial.assignees.map((a) => a.userId)
    : lockedUserId ? [lockedUserId] : [];
  const [selectedAssignees, setSelectedAssignees] = useState<string[]>(defaultAssignees);
  const [formError, setFormError] = useState<string | null>(null);

  function toggleAssignee(id: string) {
    if (id === lockedUserId) return;
    setSelectedAssignees((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleSubmit(fd: FormData) {
    setFormError(null);
    fd.delete("assigneeIds");
    for (const uid of selectedAssignees) fd.append("assigneeIds", uid);
    try {
      await action(fd);
      onSubmitted();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Ocorreu um erro ao salvar");
    }
  }

  const dueDateValue = initial?.dueDate
    ? new Date(initial.dueDate).toISOString().split("T")[0]
    : "";

  return (
    <form action={handleSubmit} className="grid gap-4">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="companyId" value={companyId} />
      {initialStatus && <input type="hidden" name="status" value={initialStatus} />}

      {/* Title */}
      <div>
        <label className={labelCls}>Título</label>
        <input name="title" required className={inputCls} defaultValue={initial?.title ?? ""} />
      </div>

      {/* Description */}
      <div>
        <label className={labelCls}>Descrição (opcional)</label>
        <textarea
          name="description"
          rows={3}
          className={`${inputCls} resize-none`}
          defaultValue={initial?.description ?? ""}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {/* Priority */}
        <div>
          <label className={labelCls}>Prioridade</label>
          <select name="priority" className={inputCls} defaultValue={initial?.priority ?? "MEDIUM"}>
            <option value="LOW">Baixa</option>
            <option value="MEDIUM">Média</option>
            <option value="HIGH">Alta</option>
          </select>
        </div>

        {/* Due date */}
        <div>
          <label className={labelCls}>Data-limite (opcional)</label>
          <input type="date" name="dueDate" className={inputCls} defaultValue={dueDateValue} />
        </div>
      </div>

      {/* Assignees */}
      <div>
        <label className={labelCls}>Responsáveis</label>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {members.map((m) => {
            const selected = selectedAssignees.includes(m.id);
            const locked = m.id === lockedUserId;
            const cls = agendaChipClasses(m.agendaColor, selected);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => toggleAssignee(m.id)}
                disabled={locked}
                title={locked ? "Você é sempre responsável por esta tarefa" : undefined}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  selected
                    ? `border-transparent ${cls.chip} ${locked ? "opacity-90 cursor-default" : ""}`
                    : "border-slate-200 dark:border-darkline bg-white dark:bg-darkpanel text-slate-600 dark:text-slate-400 hover:border-slate-300"
                }`}
              >
                <span className={`flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold ${cls.dot}`}>
                  {initials(m.name).charAt(0)}
                </span>
                {m.name.split(" ")[0]}
                {locked && <span className="ml-0.5 text-[9px] opacity-70">✓</span>}
              </button>
            );
          })}
        </div>
        {selectedAssignees.length === 0 && (
          <p className="mt-1 text-xs text-red-500">Selecione ao menos um responsável</p>
        )}
      </div>

      {formError && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>
      )}

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={selectedAssignees.length === 0}
          className="flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-50"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

/* ─── Shared styles ───────────────────────────────────────────── */

const inputCls =
  "mt-1 w-full rounded-xl border border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none transition focus:border-brand focus:bg-white dark:focus:bg-darkbg focus:ring-2 focus:ring-brand/10";
const labelCls = "block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400";

/* ─── Icons ───────────────────────────────────────────────────── */

function GearIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function EditIcon() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
    </svg>
  );
}

function MoveIcon() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20" />
    </svg>
  );
}

function CalendarSmIcon() {
  return (
    <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M8 2v4M16 2v4M3 10h18" />
    </svg>
  );
}

function KanbanEmptyIcon() {
  return (
    <svg className="h-8 w-8 text-slate-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round">
      <rect x="2" y="3" width="6" height="18" rx="1.5" />
      <rect x="10" y="3" width="6" height="12" rx="1.5" />
      <rect x="18" y="3" width="4" height="8" rx="1.5" />
    </svg>
  );
}

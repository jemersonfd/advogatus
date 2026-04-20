"use client";

import { useState, useTransition } from "react";
import { createRoomAction, updateRoomAction, deleteRoomAction } from "@/app/actions/rooms";

type Room = { id: string; name: string };

type Props = {
  initialRooms: Room[];
};

export function RoomsCrud({ initialRooms }: Props) {
  const [rooms, setRooms] = useState<Room[]>(initialRooms);
  const [isPending, startTransition] = useTransition();

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function startCreate() {
    setCreating(true);
    setNewName("");
    setCreateError(null);
  }

  function cancelCreate() {
    setCreating(false);
    setNewName("");
    setCreateError(null);
  }

  function handleCreate() {
    const trimmed = newName.trim();
    if (!trimmed) { setCreateError("Nome obrigatório."); return; }
    setCreateError(null);
    startTransition(async () => {
      try {
        await createRoomAction(trimmed);
        const tempRoom: Room = { id: `temp-${Date.now()}`, name: trimmed };
        setRooms((prev) => [...prev, tempRoom]);
        setCreating(false);
        setNewName("");
        window.location.reload();
      } catch (err) {
        setCreateError(err instanceof Error ? err.message : "Erro ao criar sala.");
      }
    });
  }

  function startEdit(room: Room) {
    setEditingId(room.id);
    setEditName(room.name);
    setEditError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditName("");
    setEditError(null);
  }

  function handleEdit(id: string) {
    const trimmed = editName.trim();
    if (!trimmed) { setEditError("Nome obrigatório."); return; }
    setEditError(null);
    startTransition(async () => {
      try {
        await updateRoomAction(id, trimmed);
        setRooms((prev) => prev.map((r) => r.id === id ? { ...r, name: trimmed } : r));
        setEditingId(null);
      } catch (err) {
        setEditError(err instanceof Error ? err.message : "Erro ao atualizar sala.");
      }
    });
  }

  function handleDelete(id: string) {
    setDeleteError(null);
    startTransition(async () => {
      try {
        await deleteRoomAction(id);
        setRooms((prev) => prev.filter((r) => r.id !== id));
        setDeletingId(null);
      } catch (err) {
        setDeleteError(err instanceof Error ? err.message : "Erro ao excluir sala.");
      }
    });
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 dark:border-zinc-800">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Salas</h2>
          <p className="mt-0.5 text-sm text-slate-400">
            {rooms.length} {rooms.length === 1 ? "sala cadastrada" : "salas cadastradas"}
          </p>
        </div>
        <button
          type="button"
          onClick={startCreate}
          disabled={creating}
          className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-60"
        >
          <PlusIcon />
          <span className="hidden sm:inline">Nova sala</span>
        </button>
      </div>

      {/* Formulário de criação */}
      {creating && (
        <div className="border-b border-slate-100 bg-slate-50 px-6 py-4 dark:border-zinc-800 dark:bg-zinc-800/40">
          <p className="mb-3 text-sm font-medium text-slate-700 dark:text-zinc-300">Nova sala</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <div className="flex-1">
              <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleCreate(); if (e.key === "Escape") cancelCreate(); }}
                placeholder="Nome da sala"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
              />
              {createError && <p className="mt-1 text-xs text-red-500">{createError}</p>}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleCreate}
                disabled={isPending}
                className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-600 disabled:opacity-60"
              >
                Salvar
              </button>
              <button
                type="button"
                onClick={cancelCreate}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lista */}
      {rooms.length === 0 && !creating ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <RoomIcon className="h-10 w-10 text-slate-300 dark:text-zinc-600" />
          <p className="text-sm text-slate-500 dark:text-zinc-400">Nenhuma sala cadastrada.</p>
          <p className="text-xs text-slate-400 dark:text-zinc-600">Clique em "Nova sala" para adicionar.</p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
          {rooms.map((room) => (
            <li key={room.id} className="flex items-center gap-3 px-6 py-4">
              {editingId === room.id ? (
                <div className="flex flex-1 flex-col gap-1 sm:flex-row sm:items-center">
                  <div className="flex-1">
                    <input
                      autoFocus
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") handleEdit(room.id); if (e.key === "Escape") cancelEdit(); }}
                      className="w-full rounded-lg border border-brand-400 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-zinc-900"
                    />
                    {editError && <p className="mt-1 text-xs text-red-500">{editError}</p>}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleEdit(room.id)}
                      disabled={isPending}
                      className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
                    >Salvar</button>
                    <button
                      onClick={cancelEdit}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-600 dark:text-zinc-300"
                    >Cancelar</button>
                  </div>
                </div>
              ) : deletingId === room.id ? (
                <div className="flex flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <p className="flex-1 text-sm text-slate-700 dark:text-zinc-300">
                    Excluir <strong>{room.name}</strong>?
                  </p>
                  {deleteError && <p className="text-xs text-red-500">{deleteError}</p>}
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleDelete(room.id)}
                      disabled={isPending}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                    >Excluir</button>
                    <button
                      onClick={() => setDeletingId(null)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-600 dark:text-zinc-300"
                    >Cancelar</button>
                  </div>
                </div>
              ) : (
                <>
                  <RoomIcon className="h-5 w-5 shrink-0 text-slate-400 dark:text-zinc-500" />
                  <span className="flex-1 text-sm font-medium text-slate-800 dark:text-zinc-100">{room.name}</span>
                  <div className="flex gap-1">
                    <button
                      title="Editar"
                      onClick={() => startEdit(room)}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                    >
                      <PencilIcon className="h-4 w-4" />
                    </button>
                    <button
                      title="Excluir"
                      onClick={() => setDeletingId(room.id)}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30 dark:hover:text-red-400"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PlusIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function PencilIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  );
}

function TrashIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

function RoomIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18M9 21V9" />
    </svg>
  );
}

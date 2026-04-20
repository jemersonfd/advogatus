"use client";

import { useState, useTransition } from "react";
import { saveDocumentAction, renameDocumentAction } from "@/app/actions/documents";

type Doc = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: Date;
  uploadedBy: { name: string } | null;
};

type Props = {
  initialDocs: Doc[];
  canDelete: boolean;
  clientId?: string;
};

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function mimeIcon(mimeType: string): string {
  if (mimeType.startsWith("image/")) return "🖼️";
  if (mimeType === "application/pdf") return "📄";
  if (mimeType.includes("word") || mimeType.includes("document")) return "📝";
  if (mimeType.includes("sheet") || mimeType.includes("excel")) return "📊";
  if (mimeType.includes("zip") || mimeType.includes("compressed")) return "🗜️";
  return "📎";
}

function mimeLabel(mimeType: string): string {
  if (!mimeType || mimeType === "application/octet-stream") return "Arquivo";
  if (mimeType === "application/pdf") return "PDF";
  if (mimeType.startsWith("image/")) return mimeType.replace("image/", "").toUpperCase();
  if (mimeType.includes("word") || mimeType.includes("document")) return "Word";
  if (mimeType.includes("sheet") || mimeType.includes("excel")) return "Excel";
  if (mimeType.includes("zip")) return "ZIP";
  if (mimeType.includes("plain")) return "TXT";
  const ext = mimeType.split("/").pop() ?? mimeType;
  return ext.toUpperCase().slice(0, 8);
}

export function DocumentsCrud({ initialDocs, canDelete, clientId }: Props) {
  const [docs, setDocs] = useState<Doc[]>(initialDocs);
  const [isPending, startTransition] = useTransition();

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [downloadError, setDownloadError] = useState<string | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    setUploadError(null);

    try {
      const res = await fetch("/api/documents/request-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: file.name, size: file.size, mimeType: file.type }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error ?? "Falha ao obter URL de upload.");
      }
      const { uploadUrl, objectKey, fileUrl } = await res.json();

      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!putRes.ok) throw new Error("Falha ao enviar arquivo para o storage.");

      const newDoc = await saveDocumentAction({
        name: file.name,
        objectKey,
        fileUrl: fileUrl ?? "",
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        clientId,
      });

      setDocs((prev) => [newDoc, ...prev]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Erro ao fazer upload.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(doc: Doc) {
    setDownloadError(null);
    try {
      const res = await fetch(`/api/documents/download?id=${doc.id}`);
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error ?? "Falha ao obter URL de download.");
      }
      const { url } = await res.json();
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.name;
      a.target = "_blank";
      a.click();
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : "Erro ao baixar.");
    }
  }

  function startRename(doc: Doc) {
    setRenamingId(doc.id);
    setRenameValue(doc.name);
    setRenameError(null);
  }

  function cancelRename() {
    setRenamingId(null);
    setRenameValue("");
    setRenameError(null);
  }

  function confirmRename(id: string) {
    const trimmed = renameValue.trim();
    if (!trimmed) { setRenameError("Nome não pode ser vazio."); return; }
    setRenameError(null);
    startTransition(async () => {
      try {
        await renameDocumentAction(id, trimmed);
        setDocs((prev) => prev.map((d) => d.id === id ? { ...d, name: trimmed } : d));
        setRenamingId(null);
      } catch (err) {
        setRenameError(err instanceof Error ? err.message : "Erro ao renomear.");
      }
    });
  }

  function handleDelete(id: string) {
    setDeleteError(null);
    startTransition(async () => {
      try {
        const res = await fetch(`/api/documents/${id}/object`, { method: "DELETE" });
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error ?? "Erro ao excluir.");
        }
        setDocs((prev) => prev.filter((d) => d.id !== id));
        setDeletingId(null);
      } catch (err) {
        setDeleteError(err instanceof Error ? err.message : "Erro ao excluir.");
      }
    });
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 dark:border-zinc-800">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Documentos</h2>
          <p className="mt-0.5 text-sm text-slate-400 dark:text-zinc-500">
            {docs.length} {docs.length === 1 ? "documento" : "documentos"}
          </p>
        </div>
        <label
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 focus-within:outline-none focus-within:ring-2 focus-within:ring-brand/40 ${uploading ? "pointer-events-none opacity-60" : ""}`}
        >
          <UploadIcon />
          {uploading ? "Enviando…" : "Enviar documento"}
          <input
            type="file"
            className="sr-only"
            onChange={handleFileChange}
            disabled={uploading}
          />
        </label>
      </div>

      {/* Errors */}
      {(uploadError || downloadError || deleteError) && (
        <div className="space-y-1 border-b border-slate-100 px-6 py-2 dark:border-zinc-800">
          {uploadError && <p className="text-sm text-red-600">{uploadError}</p>}
          {downloadError && <p className="text-sm text-red-600">{downloadError}</p>}
          {deleteError && <p className="text-sm text-red-600">{deleteError}</p>}
        </div>
      )}

      {/* Lista */}
      <div className="p-6">
      {docs.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-300 py-16 text-center dark:border-zinc-700">
          <FolderIcon className="h-10 w-10 text-slate-400 dark:text-zinc-500" />
          <p className="text-sm text-slate-500 dark:text-zinc-400">Nenhum documento enviado ainda.</p>
          <p className="text-xs text-slate-400 dark:text-zinc-600">Use o botão acima para enviar o primeiro arquivo.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-zinc-800">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 dark:border-zinc-700 dark:bg-zinc-800/50">
                <th className="px-4 py-3 text-left font-semibold text-slate-600 dark:text-zinc-300">Documento</th>
                <th className="hidden px-4 py-3 text-left font-semibold text-slate-600 dark:text-zinc-300 sm:table-cell">Tipo</th>
                <th className="hidden px-4 py-3 text-left font-semibold text-slate-600 dark:text-zinc-300 md:table-cell">Enviado por</th>
                <th className="hidden px-4 py-3 text-left font-semibold text-slate-600 dark:text-zinc-300 lg:table-cell">Tamanho</th>
                <th className="hidden px-4 py-3 text-left font-semibold text-slate-600 dark:text-zinc-300 lg:table-cell">Data</th>
                <th className="px-4 py-3 text-right font-semibold text-slate-600 dark:text-zinc-300">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {docs.map((doc) => (
                <tr key={doc.id} className="group hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                  <td className="px-4 py-3">
                    {renamingId === doc.id ? (
                      <div className="flex flex-col gap-1">
                        <input
                          className="w-full rounded-lg border border-brand-400 bg-white px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-zinc-900"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") confirmRename(doc.id);
                            if (e.key === "Escape") cancelRename();
                          }}
                          autoFocus
                        />
                        {renameError && <p className="text-xs text-red-500">{renameError}</p>}
                        <div className="flex gap-2">
                          <button
                            className="rounded bg-brand-600 px-2 py-0.5 text-xs text-white hover:bg-brand-700 disabled:opacity-50"
                            onClick={() => confirmRename(doc.id)}
                            disabled={isPending}
                          >Salvar</button>
                          <button className="rounded bg-slate-200 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-300 dark:bg-zinc-700 dark:text-zinc-300" onClick={cancelRename}>Cancelar</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-base">{mimeIcon(doc.mimeType)}</span>
                        <span className="max-w-[16rem] truncate font-medium text-slate-800 dark:text-zinc-100" title={doc.name}>{doc.name}</span>
                      </div>
                    )}
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-zinc-700 dark:text-zinc-300">
                      {mimeLabel(doc.mimeType)}
                    </span>
                  </td>
                  <td className="hidden px-4 py-3 text-slate-500 dark:text-zinc-400 md:table-cell">
                    {doc.uploadedBy?.name ?? "—"}
                  </td>
                  <td className="hidden px-4 py-3 text-slate-500 dark:text-zinc-400 lg:table-cell">
                    {formatBytes(doc.size)}
                  </td>
                  <td className="hidden px-4 py-3 text-slate-500 dark:text-zinc-400 lg:table-cell">
                    {formatDate(doc.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    {deletingId === doc.id ? (
                      <div className="flex flex-col items-end gap-1">
                        <p className="text-xs text-slate-600 dark:text-zinc-400">Confirmar exclusão?</p>
                        <div className="flex gap-2">
                          <button
                            className="rounded bg-red-600 px-2 py-0.5 text-xs text-white hover:bg-red-700 disabled:opacity-50"
                            onClick={() => handleDelete(doc.id)}
                            disabled={isPending}
                          >Excluir</button>
                          <button className="rounded bg-slate-200 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-300 dark:bg-zinc-700 dark:text-zinc-300" onClick={() => setDeletingId(null)}>Cancelar</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex justify-end gap-1">
                        <button
                          title="Baixar"
                          onClick={() => handleDownload(doc)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                        >
                          <DownloadIcon className="h-4 w-4" />
                        </button>
                        <button
                          title="Renomear"
                          onClick={() => startRename(doc)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                        >
                          <PencilIcon className="h-4 w-4" />
                        </button>
                        {canDelete && (
                          <button
                            title="Excluir"
                            onClick={() => setDeletingId(doc.id)}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30 dark:hover:text-red-400"
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      </div>
    </section>
  );
}

function UploadIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function DownloadIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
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

function FolderIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
    </svg>
  );
}

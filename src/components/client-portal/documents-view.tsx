"use client";

import { useState, useTransition } from "react";
import { saveClientDocumentSelf, renameClientDocumentSelf } from "@/app/actions/documents";
import { createPortal } from "react-dom";

type Doc = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: Date;
  uploadedById: string | null;
  uploadedBy: { name: string } | null;
};

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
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

export function DocumentsView({
  docs: initialDocs,
  clientUserId,
}: {
  docs: Doc[];
  clientUserId: string;
}) {
  const [docs, setDocs] = useState<Doc[]>(initialDocs);
  const [isPending, startTransition] = useTransition();

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [uploadName, setUploadName] = useState("");

  const [confirmDoc, setConfirmDoc] = useState<Doc | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [renameDoc, setRenameDoc] = useState<Doc | null>(null);
  const [renameName, setRenameName] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const [isRenaming, startRenameTransition] = useTransition();

  const [downloadError, setDownloadError] = useState<string | null>(null);

  function getExtension(filename: string): string {
    const dot = filename.lastIndexOf(".");
    return dot !== -1 ? filename.slice(dot) : "";
  }

  function stripExtension(filename: string): string {
    const dot = filename.lastIndexOf(".");
    return dot !== -1 ? filename.slice(0, dot) : filename;
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadError(null);
    setUploadName(stripExtension(file.name));
    setPendingFile(file);
  }

  async function handleUploadConfirm() {
    if (!pendingFile) return;
    const ext = getExtension(pendingFile.name);
    const finalName = (uploadName.trim() || stripExtension(pendingFile.name)) + ext;

    setUploading(true);
    setUploadError(null);

    try {
      const formData = new FormData();
      formData.append("file", new File([pendingFile], finalName, { type: pendingFile.type }));
      const res = await fetch("/api/documents/upload", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Falha ao fazer upload.");
      }
      const { objectKey, fileUrl } = await res.json();

      const newDoc = await saveClientDocumentSelf({
        name: finalName,
        objectKey,
        fileUrl: fileUrl ?? "",
        mimeType: pendingFile.type || "application/octet-stream",
        size: pendingFile.size,
      });

      setDocs((prev) => [{ ...newDoc, createdAt: new Date(newDoc.createdAt) }, ...prev]);
      setPendingFile(null);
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

      const fileRes = await fetch(url);
      if (!fileRes.ok) throw new Error("Falha ao baixar o arquivo.");
      const blob = await fileRes.blob();
      const objectUrl = URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = doc.name;
      a.click();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : "Erro ao baixar.");
    }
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
        setConfirmDoc(null);
      } catch (err) {
        setDeleteError(err instanceof Error ? err.message : "Erro ao excluir.");
      }
    });
  }

  function handleRename() {
    if (!renameDoc) return;
    const trimmed = renameName.trim();
    if (!trimmed) return;
    setRenameError(null);
    startRenameTransition(async () => {
      try {
        await renameClientDocumentSelf(renameDoc.id, trimmed);
        setDocs((prev) => prev.map((d) => d.id === renameDoc.id ? { ...d, name: trimmed } : d));
        setRenameDoc(null);
      } catch (err) {
        setRenameError(err instanceof Error ? err.message : "Erro ao renomear.");
      }
    });
  }

  return (
    <>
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
      {(downloadError || deleteError) && (
        <div className="space-y-1 border-b border-slate-100 px-6 py-2 dark:border-zinc-800">
          {downloadError && <p className="text-sm text-red-600">{downloadError}</p>}
          {deleteError && <p className="text-sm text-red-600">{deleteError}</p>}
        </div>
      )}

      <div className="p-6">
        {docs.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-300 py-16 text-center dark:border-zinc-700">
            <FolderIcon className="h-10 w-10 text-slate-400 dark:text-zinc-500" />
            <p className="text-sm text-slate-500 dark:text-zinc-400">
              Nenhum documento ainda.
            </p>
            <p className="text-xs text-slate-400 dark:text-zinc-600">
              Use o botão acima para enviar o primeiro arquivo.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-zinc-800">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 dark:border-zinc-700 dark:bg-zinc-800/50">
                  <th className="px-4 py-3 text-left font-semibold text-slate-600 dark:text-zinc-300">
                    Documento
                  </th>
                  <th className="hidden px-4 py-3 text-left font-semibold text-slate-600 dark:text-zinc-300 sm:table-cell">
                    Tipo
                  </th>
                  <th className="hidden px-4 py-3 text-left font-semibold text-slate-600 dark:text-zinc-300 lg:table-cell">
                    Tamanho
                  </th>
                  <th className="hidden px-4 py-3 text-left font-semibold text-slate-600 dark:text-zinc-300 lg:table-cell">
                    Data
                  </th>
                  <th className="px-4 py-3 text-right font-semibold text-slate-600 dark:text-zinc-300">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {docs.map((doc) => {
                  const canDelete = true;
                  return (
                    <tr key={doc.id} className="group hover:bg-slate-50 dark:hover:bg-zinc-800/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="text-base">{mimeIcon(doc.mimeType)}</span>
                          <span
                            className="max-w-[16rem] truncate font-medium text-slate-800 dark:text-zinc-100"
                            title={doc.name}
                          >
                            {doc.name}
                          </span>
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 sm:table-cell">
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-zinc-700 dark:text-zinc-300">
                          {mimeLabel(doc.mimeType)}
                        </span>
                      </td>
                      <td className="hidden px-4 py-3 text-slate-500 dark:text-zinc-400 lg:table-cell">
                        {formatBytes(doc.size)}
                      </td>
                      <td className="hidden px-4 py-3 text-slate-500 dark:text-zinc-400 lg:table-cell">
                        {formatDate(doc.createdAt)}
                      </td>
                      <td className="px-4 py-3">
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
                            onClick={() => { setRenameError(null); setRenameName(doc.name); setRenameDoc(doc); }}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                          >
                            <PencilIcon className="h-4 w-4" />
                          </button>
                          {canDelete && (
                            <button
                              title="Excluir"
                              onClick={() => { setDeleteError(null); setConfirmDoc(doc); }}
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30 dark:hover:text-red-400"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>

    {/* Modal de confirmação de exclusão */}
    {confirmDoc && typeof window !== "undefined" && createPortal(
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        onClick={(e) => { if (e.target === e.currentTarget) setConfirmDoc(null); }}
      >
        <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900">
          <div className="flex items-start gap-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/30">
              <TrashIcon className="h-5 w-5 text-red-600 dark:text-red-400" />
            </div>
            <div className="flex-1">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Excluir documento
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
                Tem certeza que deseja excluir{" "}
                <span className="font-medium text-slate-700 dark:text-zinc-200">
                  {confirmDoc.name}
                </span>
                ? Esta ação não pode ser desfeita.
              </p>
              {deleteError && (
                <p className="mt-2 text-sm text-red-600">{deleteError}</p>
              )}
            </div>
          </div>
          <div className="mt-5 flex justify-end gap-3">
            <button
              onClick={() => setConfirmDoc(null)}
              disabled={isPending}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancelar
            </button>
            <button
              onClick={() => handleDelete(confirmDoc.id)}
              disabled={isPending}
              className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
            >
              {isPending ? "Excluindo…" : "Excluir"}
            </button>
          </div>
        </div>
      </div>,
      document.body
    )}

    {/* Modal de renomear documento */}
    {renameDoc && typeof window !== "undefined" && createPortal(
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        onClick={(e) => { if (e.target === e.currentTarget && !isRenaming) setRenameDoc(null); }}
      >
        <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900">
          <div className="flex items-start gap-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-zinc-800">
              <PencilIcon className="h-5 w-5 text-slate-600 dark:text-zinc-300" />
            </div>
            <div className="flex-1">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Renomear documento
              </h3>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-zinc-400">
                {mimeIcon(renameDoc.mimeType)} {mimeLabel(renameDoc.mimeType)}
              </p>
            </div>
          </div>

          <div className="mt-5">
            <label className="block text-sm font-medium text-slate-700 dark:text-zinc-300">
              Novo nome
            </label>
            <input
              autoFocus
              type="text"
              value={renameName}
              onChange={(e) => setRenameName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !isRenaming) handleRename(); }}
              disabled={isRenaming}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
              placeholder="Nome do documento"
            />
            {renameError && (
              <p className="mt-2 text-sm text-red-600">{renameError}</p>
            )}
          </div>

          <div className="mt-5 flex justify-end gap-3">
            <button
              onClick={() => setRenameDoc(null)}
              disabled={isRenaming}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancelar
            </button>
            <button
              onClick={handleRename}
              disabled={isRenaming || !renameName.trim()}
              className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-600 disabled:opacity-50"
            >
              {isRenaming ? "Salvando…" : "Salvar"}
            </button>
          </div>
        </div>
      </div>,
      document.body
    )}

    {/* Modal de envio de documento */}
    {pendingFile && typeof window !== "undefined" && createPortal(
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        onClick={(e) => { if (e.target === e.currentTarget && !uploading) setPendingFile(null); }}
      >
        <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900">
          <div className="flex items-start gap-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand/10">
              <UploadIcon />
            </div>
            <div className="flex-1">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Enviar documento
              </h3>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-zinc-400">
                {mimeIcon(pendingFile.type)}{" "}
                <span className="font-medium">{pendingFile.name}</span>{" "}
                &middot; {formatBytes(pendingFile.size)}
              </p>
            </div>
          </div>

          <div className="mt-5">
            <label className="block text-sm font-medium text-slate-700 dark:text-zinc-300">
              Renomear o arquivo (opcional)
            </label>
            <div className="mt-1.5 flex items-center rounded-xl border border-slate-200 bg-slate-50 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20 dark:border-zinc-700 dark:bg-zinc-800">
              <input
                autoFocus
                type="text"
                value={uploadName}
                onChange={(e) => setUploadName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !uploading) handleUploadConfirm(); }}
                disabled={uploading}
                className="flex-1 bg-transparent px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 disabled:opacity-60 dark:text-white"
                placeholder="Nome do arquivo"
              />
              <span className="pr-3 text-sm text-slate-400 dark:text-zinc-500">
                {getExtension(pendingFile.name)}
              </span>
            </div>
            {uploadError && (
              <p className="mt-2 text-sm text-red-600">{uploadError}</p>
            )}
          </div>

          <div className="mt-5 flex justify-end gap-3">
            <button
              onClick={() => setPendingFile(null)}
              disabled={uploading}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancelar
            </button>
            <button
              onClick={handleUploadConfirm}
              disabled={uploading}
              className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-600 disabled:opacity-50"
            >
              {uploading ? (
                <>
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                  </svg>
                  Enviando…
                </>
              ) : "Enviar"}
            </button>
          </div>
        </div>
      </div>,
      document.body
    )}
  </>
  );
}

function UploadIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function DownloadIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function TrashIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

function FolderIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function PencilIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  );
}

"use client";

import { useState } from "react";

type Doc = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: Date;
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

/**
 * Lista de documentos em modo somente-leitura para o portal do cliente.
 * Permite apenas baixar — não há upload, renomeação nem exclusão.
 */
export function DocumentsView({ docs }: { docs: Doc[] }) {
  const [downloadError, setDownloadError] = useState<string | null>(null);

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

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="border-b border-slate-100 px-6 py-5 dark:border-zinc-800">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Documentos</h2>
        <p className="mt-0.5 text-sm text-slate-400 dark:text-zinc-500">
          {docs.length} {docs.length === 1 ? "documento" : "documentos"}
        </p>
      </div>

      {downloadError && (
        <div className="border-b border-slate-100 px-6 py-2 dark:border-zinc-800">
          <p className="text-sm text-red-600">{downloadError}</p>
        </div>
      )}

      <div className="p-6">
        {docs.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-300 py-16 text-center dark:border-zinc-700">
            <FolderIcon className="h-10 w-10 text-slate-400 dark:text-zinc-500" />
            <p className="text-sm text-slate-500 dark:text-zinc-400">
              Nenhum documento disponível.
            </p>
            <p className="text-xs text-slate-400 dark:text-zinc-600">
              Os documentos enviados pelo escritório aparecerão aqui.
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
                {docs.map((doc) => (
                  <tr
                    key={doc.id}
                    className="group hover:bg-slate-50 dark:hover:bg-zinc-800/40"
                  >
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
                      </div>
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

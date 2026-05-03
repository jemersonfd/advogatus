"use client";

import { useState } from "react";
import { AppModal } from "@/components/ui/app-modal";
import { saveStepDocument } from "@/app/actions/step-documents";

export type StepDocumentItem = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: string;
  uploadedByName: string | null;
};

export type StepForModal = {
  id: string;
  title: string;
  description: string | null;
  occurredAt: string;
  source: string;
  visibleToClient: boolean;
  documents: StepDocumentItem[];
};

type Props = {
  open: boolean;
  onClose: () => void;
  step: StepForModal | null;
  /** true = ADMIN/MANAGER/USER (advogado) — pode subir/excluir.
   *  false = CLIENT — só visualiza/baixa.  */
  canUpload: boolean;
};

function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function mimeIcon(mime: string): string {
  if (mime.startsWith("image/")) return "🖼️";
  if (mime === "application/pdf") return "📄";
  if (mime.includes("word") || mime.includes("document")) return "📝";
  if (mime.includes("sheet") || mime.includes("excel")) return "📊";
  if (mime.includes("zip") || mime.includes("compressed")) return "🗜️";
  return "📎";
}

export function StepDetailModal({ open, onClose, step, canUpload }: Props) {
  const [tab, setTab] = useState<"info" | "docs">("info");
  const [docs, setDocs] = useState<StepDocumentItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Reseta lista a cada vez que o modal abre numa nova etapa.
  // (Comparar pelo id evita resetar enquanto o usuário interage.)
  const [lastStepId, setLastStepId] = useState<string | null>(null);
  if (step && step.id !== lastStepId) {
    setLastStepId(step.id);
    setDocs(step.documents);
    setTab("info");
    setUploadError(null);
    setDownloadError(null);
    setDeleteError(null);
  }

  if (!step) return null;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (!step) return;
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    setUploadError(null);
    try {
      const res = await fetch(`/api/process-steps/${step.id}/documents/request-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: file.name, size: file.size, mimeType: file.type }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Falha ao obter URL de upload.");
      }
      const { uploadUrl, objectKey, fileUrl } = await res.json();

      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!putRes.ok) throw new Error("Falha ao enviar arquivo para o storage.");

      const newDoc = await saveStepDocument({
        stepId: step.id,
        name: file.name,
        objectKey,
        fileUrl: fileUrl ?? "",
        mimeType: file.type || "application/octet-stream",
        size: file.size,
      });
      setDocs((prev) => [newDoc, ...prev]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Erro ao fazer upload.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(doc: StepDocumentItem) {
    setDownloadError(null);
    try {
      const res = await fetch(`/api/process-step-documents/${doc.id}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Falha ao gerar URL de download.");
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

  async function handleDelete(id: string) {
    setDeleteError(null);
    try {
      const res = await fetch(`/api/process-step-documents/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Falha ao excluir.");
      }
      setDocs((prev) => prev.filter((d) => d.id !== id));
      setDeletingId(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Erro ao excluir.");
    }
  }

  const isDatajud = step.source === "DATAJUD";

  return (
    <AppModal open={open} onClose={onClose} title="Movimentação" size="2xl">
      {/* Tabs */}
      <div className="-mx-5 -mt-4 mb-4 border-b border-slate-200 px-5">
        <div className="flex gap-1">
          <TabButton active={tab === "info"} onClick={() => setTab("info")}>
            Dados da Movimentação
          </TabButton>
          <TabButton active={tab === "docs"} onClick={() => setTab("docs")}>
            Documentos
            <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${tab === "docs" ? "bg-brand text-white" : "bg-slate-200 text-slate-600"}`}>
              {docs.length}
            </span>
          </TabButton>
        </div>
      </div>

      {/* Altura fixa para o modal não "saltar" ao trocar de aba e caber
          confortavelmente pelo menos 3 documentos (upload bar + 3 linhas). */}
      <div className="min-h-[440px]">
      {tab === "info" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-base font-semibold text-slate-900">{step.title}</h4>
            {isDatajud && (
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-600">
                DataJud
              </span>
            )}
            {step.visibleToClient ? (
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand">
                Visível ao cliente
              </span>
            ) : (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                Interno
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Ocorrida em{" "}
            {new Date(step.occurredAt).toLocaleDateString("pt-BR", {
              day: "2-digit",
              month: "long",
              year: "numeric",
            })}
          </p>
          {step.description ? (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Descrição</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{step.description}</p>
            </div>
          ) : (
            <p className="text-sm italic text-slate-400">Sem descrição.</p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {canUpload && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">
                Anexe documentos relacionados a esta movimentação. {step.visibleToClient ? "O cliente conseguirá baixá-los." : "Apenas usuários internos verão (etapa marcada como interna)."}
              </p>
              <label
                className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-600 ${uploading ? "pointer-events-none opacity-60" : ""}`}
              >
                <UploadIcon />
                {uploading ? "Enviando…" : "Enviar"}
                <input type="file" className="sr-only" onChange={handleFileChange} disabled={uploading} />
              </label>
            </div>
          )}

          {(uploadError || downloadError || deleteError) && (
            <div className="space-y-1">
              {uploadError && <p className="text-xs text-red-600">{uploadError}</p>}
              {downloadError && <p className="text-xs text-red-600">{downloadError}</p>}
              {deleteError && <p className="text-xs text-red-600">{deleteError}</p>}
            </div>
          )}

          {docs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
              <p className="text-sm text-slate-400">Nenhum documento anexado.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
              {docs.map((doc) => (
                <li key={doc.id} className="flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
                  <span className="text-lg">{mimeIcon(doc.mimeType)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800" title={doc.name}>
                      {doc.name}
                    </p>
                    <p className="text-xs text-slate-400">
                      {formatBytes(doc.size)}
                      {doc.uploadedByName ? ` · ${doc.uploadedByName}` : ""}
                      {" · "}
                      {new Date(doc.createdAt).toLocaleDateString("pt-BR")}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDownload(doc)}
                      title="Baixar"
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                    >
                      <DownloadIcon />
                    </button>
                    {canUpload && (
                      deletingId === doc.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDelete(doc.id)}
                            className="rounded bg-red-600 px-2 py-0.5 text-xs font-semibold text-white hover:bg-red-700"
                          >
                            Excluir
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingId(null)}
                            className="rounded bg-slate-200 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-300"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDeletingId(doc.id)}
                          title="Excluir"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                        >
                          <TrashIcon />
                        </button>
                      )
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      </div>
    </AppModal>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`-mb-px inline-flex items-center border-b-2 px-3 py-2.5 text-sm font-medium transition ${active ? "border-brand text-brand" : "border-transparent text-slate-500 hover:text-slate-700"}`}
    >
      {children}
    </button>
  );
}

function UploadIcon() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}

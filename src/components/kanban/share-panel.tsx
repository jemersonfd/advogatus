"use client";

import { useState, useTransition } from "react";
import { generateKanbanShareToken, revokeKanbanShareToken } from "@/app/actions/share";

export function SharePanel({
  companyId,
  initialToken,
}: {
  companyId: string;
  initialToken: string | null;
}) {
  const [token, setToken] = useState<string | null>(initialToken);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const publicUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/shared/kanban/${token}`
      : token
        ? `/shared/kanban/${token}`
        : "";

  function handleCopy() {
    navigator.clipboard.writeText(publicUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function handleGenerate() {
    setError(null);
    startTransition(async () => {
      try {
        const newToken = await generateKanbanShareToken(companyId);
        setToken(newToken);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Erro ao gerar link");
      }
    });
  }

  function handleRevoke() {
    setError(null);
    startTransition(async () => {
      try {
        await revokeKanbanShareToken(companyId);
        setToken(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Erro ao revogar link");
      }
    });
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-darkline dark:bg-darkpanel">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-6 py-4 text-left transition hover:bg-slate-50 dark:hover:bg-darkbg/60"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/10 text-brand dark:bg-brand-500/15 dark:text-brand-300">
            <LinkIcon />
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-zinc-100">Compartilhar quadro</p>
            <p className="text-xs text-slate-400 dark:text-zinc-500">
              {token ? "Link público ativo" : "Sem link público ativo"}
            </p>
          </div>
        </div>
        <ChevronIcon open={open} />
      </button>

      {open && (
        <div className="border-t border-slate-100 px-6 py-5 space-y-4 dark:border-darkline">
          {error && (
            <p className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-600 dark:bg-red-900/20 dark:text-red-400">{error}</p>
          )}

          {token ? (
            <>
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-zinc-500">
                  Link público
                </p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    readOnly
                    value={publicUrl}
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-700 font-mono focus:outline-none dark:border-darkline dark:bg-darkbg dark:text-zinc-300"
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-brand sm:w-auto dark:border-darkline dark:bg-darkbg dark:text-zinc-300 dark:hover:bg-darkpanel dark:hover:text-brand-300"
                  >
                    {copied ? <CheckIcon /> : <CopyIcon />}
                    {copied ? "Copiado!" : "Copiar"}
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-400 dark:text-zinc-500">
                Qualquer pessoa com este link pode visualizar o quadro sem precisar fazer login. Revogue o link para desativar o acesso.
              </p>
              <button
                type="button"
                onClick={handleRevoke}
                disabled={isPending}
                className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-100 disabled:opacity-50 dark:border-red-900/40 dark:bg-red-900/20 dark:text-red-400 dark:hover:bg-red-900/30"
              >
                <TrashIcon />
                {isPending ? "Revogando…" : "Revogar link"}
              </button>
            </>
          ) : (
            <>
              <p className="text-sm text-slate-500 dark:text-zinc-400">
                Gere um link público para compartilhar o quadro de tarefas com clientes ou parceiros sem precisar de login.
              </p>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={isPending}
                className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-50"
              >
                <LinkIcon />
                {isPending ? "Gerando…" : "Gerar link público"}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function LinkIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      className={`h-4 w-4 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

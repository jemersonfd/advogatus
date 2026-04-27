"use client";

import { useEffect } from "react";

type AppModalProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  size?: "md" | "lg" | "xl" | "2xl";
};

const sizeClass: Record<NonNullable<AppModalProps["size"]>, string> = {
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
};

export function AppModal({ open, title, onClose, children, size = "lg" }: AppModalProps) {
  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto overscroll-behavior-contain">
      <button
        type="button"
        className="fixed inset-0 z-0 bg-black/45"
        aria-label="Fechar modal"
        onClick={onClose}
      />
      <div className="relative z-10 flex min-h-full items-center justify-center p-3 sm:p-6 pointer-events-none">
        <div
          className={`pointer-events-auto flex w-full ${sizeClass[size]} max-h-[calc(100dvh-1.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900 sm:max-h-[calc(100dvh-2rem)]`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="app-modal-title"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-zinc-700">
            <h3 id="app-modal-title" className="text-lg font-semibold text-slate-900 dark:text-white">
              {title}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-md p-1 text-slate-500 hover:bg-brand-50 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              ✕
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 [-webkit-overflow-scrolling:touch]">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

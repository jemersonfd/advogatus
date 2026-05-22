"use client";

import { useEffect, useMemo, useState } from "react";

type BrowserId = "chrome" | "edge" | "firefox" | "safari" | "outro";

function detectBrowser(): BrowserId {
  if (typeof navigator === "undefined") return "outro";
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("edg/")) return "edge";
  if (ua.includes("firefox")) return "firefox";
  if (ua.includes("chrome") || ua.includes("crios")) return "chrome";
  if (ua.includes("safari")) return "safari";
  return "outro";
}

const BROWSER_LABEL: Record<BrowserId, string> = {
  chrome: "Chrome",
  edge: "Edge",
  firefox: "Firefox",
  safari: "Safari",
  outro: "seu navegador",
};

const UNBLOCK_STEPS: Record<BrowserId, string[]> = {
  chrome: [
    'Clique no ícone de cadeado (ou "Não seguro") à esquerda do endereço.',
    'Abra "Configurações do site" (ou "Permissões").',
    'Em "Notificações", selecione "Permitir".',
    'Volte aqui e clique em "Verificar novamente".',
  ],
  edge: [
    "Clique no ícone de cadeado à esquerda do endereço.",
    'Abra "Permissões para este site".',
    'Em "Notificações", selecione "Permitir".',
    'Volte aqui e clique em "Verificar novamente".',
  ],
  firefox: [
    "Clique no ícone de cadeado à esquerda do endereço.",
    'Em "Permissões", encontre "Enviar notificações".',
    'Clique no "X" para limpar a configuração e marque "Permitir".',
    'Volte aqui e clique em "Verificar novamente".',
  ],
  safari: [
    "Abra Safari → Ajustes (ou Preferências).",
    'Vá em "Sites" → "Notificações".',
    "Localize este site na lista e mude para \"Permitir\".",
    'Volte aqui e clique em "Verificar novamente".',
  ],
  outro: [
    "Abra as configurações de permissões do site no seu navegador.",
    'Localize "Notificações" e troque para "Permitir".',
    'Volte aqui e clique em "Verificar novamente".',
  ],
};

async function getVapidPublicKey(): Promise<string | null> {
  try {
    const res = await fetch("/api/push/vapid-public-key");
    if (!res.ok) return null;
    const data = (await res.json()) as { publicKey?: string };
    return data.publicKey ?? null;
  } catch {
    return null;
  }
}

function urlBase64ToArrayBuffer(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray.buffer as ArrayBuffer;
}

async function subscribeDevice(vapidKey: string): Promise<boolean> {
  const reg = await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  const sub =
    existing ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToArrayBuffer(vapidKey),
    }));

  const subJson = sub.toJSON() as {
    endpoint?: string;
    keys?: { p256dh?: string; auth?: string };
  };

  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(subJson),
  });
  return res.ok;
}

function PermissionDeniedModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const browser = useMemo(() => detectBrowser(), []);
  const [recheckMsg, setRecheckMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) { setRecheckMsg(null); return; }
    const onEsc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  if (!open) return null;

  function handleRecheck() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "denied") {
      setRecheckMsg("Permissão liberada! Feche este aviso e tente ativar novamente.");
    } else {
      setRecheckMsg("A permissão ainda está bloqueada. Siga os passos acima e tente novamente.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-[999] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Permissão de notificações bloqueada"
    >
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 dark:bg-zinc-900 dark:ring-zinc-700">
        {/* Header */}
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4 dark:border-zinc-800">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-500/15">
            <svg
              className="h-5 w-5 text-amber-600 dark:text-amber-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.8}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m0 3.75h.008M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"
              />
            </svg>
          </div>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Notificações bloqueadas
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              O {BROWSER_LABEL[browser]} bloqueou a permissão para este site. Siga os passos
              abaixo para liberar manualmente.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="shrink-0 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-slate-400 dark:text-zinc-500">
            Como liberar no {BROWSER_LABEL[browser]}
          </p>
          <ol className="list-decimal space-y-2 pl-5">
            {UNBLOCK_STEPS[browser].map((step, i) => (
              <li key={i} className="text-sm text-slate-700 dark:text-zinc-300">
                {step}
              </li>
            ))}
          </ol>

          {recheckMsg && (
            <div
              className={`mt-4 rounded-xl border px-4 py-2.5 text-sm ${
                recheckMsg.includes("liberada")
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                  : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
              }`}
            >
              {recheckMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3 dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={handleRecheck}
            className="flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992V4.356M2.985 19.644v-4.992h4.992m12.018-3.348a8.25 8.25 0 0 1-15.063 4.59l-1.95-1.95M2.985 9.348a8.25 8.25 0 0 1 15.063-4.59l1.95 1.95" />
            </svg>
            Já liberei, verificar
          </button>
        </div>
      </div>
    </div>
  );
}

export function NotificationPrompt() {
  const [show, setShow] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [showDeniedModal, setShowDeniedModal] = useState(false);

  useEffect(() => {
    if (!("Notification" in window) || !("serviceWorker" in navigator)) return;
    if (sessionStorage.getItem("notif-prompt-dismissed")) return;
    if (Notification.permission === "default") {
      setShow(true);
    } else if (Notification.permission === "denied") {
      setShowDeniedModal(true);
    }
  }, []);

  async function handleAllow() {
    setShow(false);
    const permission = await Notification.requestPermission();
    if (permission === "denied") {
      setShowDeniedModal(true);
      return;
    }
    if (permission !== "granted") return;

    const vapidKey = await getVapidPublicKey();
    if (!vapidKey) return;

    try {
      await subscribeDevice(vapidKey);
    } catch (err) {
      console.error("[Push] Falha ao ativar notificações:", err);
    }
  }

  function handleDismiss() {
    sessionStorage.setItem("notif-prompt-dismissed", "1");
    setDismissed(true);
  }

  return (
    <>
      <PermissionDeniedModal
        open={showDeniedModal}
        onClose={() => setShowDeniedModal(false)}
      />

      {show && !dismissed && (
        <div
          className="fixed bottom-20 left-0 right-0 z-50 p-4 safe-bottom"
          role="dialog"
          aria-label="Ativar notificações"
        >
          <div className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-2xl ring-1 ring-slate-200 dark:bg-zinc-900 dark:ring-zinc-700">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand text-white">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Ativar lembretes</p>
              <p className="text-xs text-slate-500 dark:text-zinc-400">Avise 15 min antes de cada compromisso</p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={handleDismiss}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                Agora não
              </button>
              <button
                onClick={handleAllow}
                className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800"
              >
                Ativar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

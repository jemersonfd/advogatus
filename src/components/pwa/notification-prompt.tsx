"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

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

export function NotificationPrompt() {
  const pathname = usePathname();
  const [show, setShow] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!pathname.startsWith("/dashboard")) return;
    if (!("Notification" in window) || !("serviceWorker" in navigator)) return;
    if (Notification.permission !== "default") return;
    if (sessionStorage.getItem("notif-prompt-dismissed")) return;
    setShow(true);
  }, [pathname]);

  if (!show || dismissed) return null;

  async function handleAllow() {
    setShow(false);
    const permission = await Notification.requestPermission();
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
  );
}

"use client";

import { useEffect, useRef } from "react";

const POLL_INTERVAL_MS = 60_000; // 1 minuto
const REMINDERS_LOCK_KEY = "jol_reminders_last_run";
const REMINDERS_COOLDOWN_MS = 55_000;

interface RecentNotification {
  id: string;
  title: string;
  message: string;
  link: string | null;
  createdAt: string;
}

async function fetchCompanyIconUrl(): Promise<string> {
  try {
    const res = await fetch("/api/pwa/my-icon");
    if (!res.ok) return "/icons/icon-192.png";
    const data = await res.json() as { iconUrl: string };
    return data.iconUrl ?? "/icons/icon-192.png";
  } catch {
    return "/icons/icon-192.png";
  }
}

async function showSwNotification(n: RecentNotification, iconUrl: string) {
  if (!("serviceWorker" in navigator) || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(n.title, {
      body: n.message,
      icon: iconUrl,
      badge: "/icons/icon-192.png",
      tag: n.id,
      data: { url: n.link ?? "/dashboard/agenda" },
    });
  } catch (err) {
    console.warn("[Notif] Falha ao exibir via SW:", err);
  }
}

function shouldRunReminders(): boolean {
  try {
    const last = localStorage.getItem(REMINDERS_LOCK_KEY);
    if (last) {
      const elapsed = Date.now() - Number(last);
      if (elapsed < REMINDERS_COOLDOWN_MS) return false;
    }
    localStorage.setItem(REMINDERS_LOCK_KEY, String(Date.now()));
    return true;
  } catch {
    return true;
  }
}

export function SwRegister() {
  const lastSeenRef = useRef<string>(new Date().toISOString());
  const iconUrlRef = useRef<string>("/icons/icon-192.png");
  // IDs de notificações já exibidas nesta sessão (FCM ou polling).
  // Evita que o polling re-exiba o que o FCM já mostrou (e vice-versa).
  const handledIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    // Busca o ícone da empresa uma vez por sessão
    fetchCompanyIconUrl().then((url) => { iconUrlRef.current = url; });

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(async (reg) => {
        reg.update().catch(() => {});

        // Quando o FCM entrega um push, o SW manda esta mensagem.
        // Marcamos o ID como já exibido para o polling não re-exibir.
        navigator.serviceWorker.addEventListener("message", (event) => {
          if (event.data?.type === "PUSH_RECEIVED") {
            const id = event.data.payload?.id as string | undefined;
            if (id) handledIdsRef.current.add(id);
          }
        });

        if ("periodicSync" in reg) {
          try {
            const status = await navigator.permissions.query({
              name: "periodic-background-sync" as PermissionName,
            });
            if (status.state === "granted") {
              await (reg as unknown as {
                periodicSync: {
                  register(tag: string, opts: { minInterval: number }): Promise<void>;
                };
              }).periodicSync.register("agenda-reminders", {
                minInterval: POLL_INTERVAL_MS,
              });
            }
          } catch {
            // browser não suporta
          }
        }
      })
      .catch((err) => console.error("[SW] Falha ao registrar:", err));

    async function tick() {
      if (shouldRunReminders()) {
        try {
          await fetch("/api/push/send-reminders");
        } catch {
          // sem conexão
        }
      }

      if (!("Notification" in window) || Notification.permission !== "granted") return;
      try {
        const since = lastSeenRef.current;
        const res = await fetch(
          `/api/notifications/recent?since=${encodeURIComponent(since)}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as { notifications: RecentNotification[] };
        if (data.notifications.length > 0) {
          // Avança o cursor independentemente — evita re-encontrar as mesmas
          // notificações no próximo tick mesmo que não as exibamos.
          lastSeenRef.current = new Date().toISOString();
          for (const n of data.notifications) {
            if (handledIdsRef.current.has(n.id)) {
              // Já exibida via FCM (ou tick anterior) — não re-exibir.
              continue;
            }
            handledIdsRef.current.add(n.id);
            await showSwNotification(n, iconUrlRef.current);
          }
        }
      } catch {
        // silencia erros de rede
      }
    }

    tick();
    const id = setInterval(tick, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, []);

  return null;
}

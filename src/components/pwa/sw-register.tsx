"use client";

import { useEffect } from "react";

export function SwRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(async (reg) => {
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
                minInterval: 10 * 60 * 1000,
              });
            }
          } catch {
          }
        }
      })
      .catch((err) => console.error("[SW] Falha ao registrar:", err));
  }, []);

  return null;
}

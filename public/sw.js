const CACHE_NAME = "juridico-v4";

const SHELL_URLS = [
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

// ─── Install ─────────────────────────────────────────────────────────────────
self.addEventListener("install", (event) => {
  // Cache apenas recursos estáticos garantidos — evitar falhas no install
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(SHELL_URLS.map((url) => cache.add(url)))
      )
      .then(() => self.skipWaiting())
  );
});

// ─── Activate ────────────────────────────────────────────────────────────────
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

// ─── Push ────────────────────────────────────────────────────────────────────
self.addEventListener("push", (event) => {
  console.log("[SW] Push recebido:", event.data ? "com dados" : "SEM DADOS");

  let payload = {
    title: "Jurídico Online",
    body: "Lembrete de compromisso",
    url: "/dashboard/agenda",
  };

  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() };
    } catch {
      payload.body = event.data.text();
    }
  } else {
    payload.body = "⚠️ Push sem dados — possível problema de chave VAPID";
  }

  // Notifica o servidor que o push event disparou (para diagnóstico)
  const echoBody = JSON.stringify({
    event: "push_received",
    hasData: !!event.data,
    title: payload.title,
  });
  fetch("/api/push/echo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: echoBody,
  }).catch(() => {});

  event.waitUntil(
    self.registration
      .showNotification(payload.title, {
        body: payload.body,
        icon: payload.icon || "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        data: { url: payload.url },
        // Usa o ID da notificação como tag para deduplicar com o polling do sw-register.
        // Se dois push chegarem para a mesma notificação (múltiplas subscriptions),
        // o Chrome substitui silenciosamente em vez de duplicar.
        tag: payload.id || "agenda-reminder",
        renotify: false,
      })
      .then(() => {
        console.log("[SW] Notificação exibida com sucesso.");
        self.clients
          .matchAll({ includeUncontrolled: true })
          .then((clients) =>
            clients.forEach((c) =>
              c.postMessage({ type: "PUSH_RECEIVED", payload })
            )
          );
      })
      .catch((err) => {
        console.error("[SW] Falha ao exibir notificação:", err);
        // Reporta o erro ao servidor
        fetch("/api/push/echo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ event: "show_notification_error", error: String(err) }),
        }).catch(() => {});
      })
  );
});

// ─── Notification click ───────────────────────────────────────────────────────
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url =
    (event.notification.data && event.notification.data.url) ||
    "/dashboard/agenda";
  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (
            client.url.includes(self.location.origin) &&
            "focus" in client
          ) {
            client.navigate(url);
            return client.focus();
          }
        }
        if (clients.openWindow) return clients.openWindow(url);
      })
  );
});

// ─── Periodic sync ───────────────────────────────────────────────────────────
self.addEventListener("periodicsync", (event) => {
  if (event.tag === "agenda-reminders") {
    event.waitUntil(fetch("/api/push/send-reminders"));
  }
});

// ─── Fetch ───────────────────────────────────────────────────────────────────
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (
    url.origin !== self.location.origin ||
    request.method !== "GET" ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/_next/webpack-hmr")
  ) {
    return;
  }

  // Recursos estáticos (_next/static) → cache-first
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/")
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            caches
              .open(CACHE_NAME)
              .then((c) => c.put(request, response.clone()));
          }
          return response;
        });
      })
    );
    return;
  }

  // Páginas → network-first, fallback para cache
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          caches
            .open(CACHE_NAME)
            .then((c) => c.put(request, response.clone()));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});

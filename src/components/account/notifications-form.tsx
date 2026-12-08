"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { updateMyNotificationPrefs } from "@/app/actions/users";

const LEAD_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 15, label: "15 minutos" },
  { value: 30, label: "30 minutos" },
  { value: 45, label: "45 minutos" },
  { value: 60, label: "1 hora" },
];

type Initial = { enabled: boolean; leadMinutes: number };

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
    'Volte aqui e clique em "Já liberei, verificar".',
  ],
  edge: [
    "Clique no ícone de cadeado à esquerda do endereço.",
    'Abra "Permissões para este site".',
    'Em "Notificações", selecione "Permitir".',
    'Volte aqui e clique em "Já liberei, verificar".',
  ],
  firefox: [
    "Clique no ícone de cadeado à esquerda do endereço.",
    'Em "Permissões", encontre "Enviar notificações".',
    'Clique no "X" para limpar a configuração e marque "Permitir".',
    'Volte aqui e clique em "Já liberei, verificar".',
  ],
  safari: [
    "Abra Safari → Ajustes (ou Preferências).",
    'Vá em "Sites" → "Notificações".',
    'Localize este site na lista e mude para "Permitir".',
    'Volte aqui e clique em "Já liberei, verificar".',
  ],
  outro: [
    "Abra as configurações de permissões do site no seu navegador.",
    'Localize "Notificações" e troque para "Permitir".',
    'Volte aqui e clique em "Já liberei, verificar".',
  ],
};

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; ++i) out[i] = raw.charCodeAt(i);
  return out;
}

function PermissionDeniedModal({
  open,
  onClose,
  onPermissionRestored,
}: {
  open: boolean;
  onClose: () => void;
  onPermissionRestored: () => void;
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
      setRecheckMsg("Permissão liberada! Feche este aviso e toque em Ativar para concluir.");
      onPermissionRestored();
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

export function NotificationsForm({ initial }: { initial: Initial }) {
  const router = useRouter();

  const [enabled, setEnabled] = useState<boolean>(initial.enabled);
  const [leadMinutes, setLeadMinutes] = useState<number>(initial.leadMinutes);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [busy, setBusy] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [testingLocal, setTestingLocal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [showDeniedModal, setShowDeniedModal] = useState(false);
  const [companyIconUrl, setCompanyIconUrl] = useState("/icons/icon-192.png");

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPermission("unsupported");
      return;
    }
    const perm = Notification.permission;
    setPermission(perm);
    if (perm === "denied") {
      setShowDeniedModal(true);
    }
  }, []);

  useEffect(() => {
    fetch("/api/pwa/my-icon")
      .then((r) => r.json())
      .then((d: { iconUrl?: string }) => { if (d.iconUrl) setCompanyIconUrl(d.iconUrl); })
      .catch(() => {});
  }, []);

  function clearMessages() {
    setError(null);
    setSavedMsg(null);
  }

  async function handleEnable() {
    clearMessages();
    if (permission === "unsupported") {
      setError("Seu navegador não suporta notificações push.");
      return;
    }
    if (permission === "denied") {
      setShowDeniedModal(true);
      return;
    }
    setBusy(true);
    try {
      // 1) Permissão do navegador
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm === "denied") {
        setShowDeniedModal(true);
        return;
      }
      if (perm !== "granted") {
        setError("Permissão não concedida.");
        return;
      }

      // 2) Service worker
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      // 3) VAPID public key
      const keyRes = await fetch("/api/push/vapid-public-key");
      const { publicKey } = (await keyRes.json()) as { publicKey?: string };
      if (!publicKey) {
        setError("Servidor sem chave de notificação configurada.");
        return;
      }

      // 4) Inscreve o navegador
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const keyBytes = urlBase64ToUint8Array(publicKey);
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes.buffer.slice(
            keyBytes.byteOffset,
            keyBytes.byteOffset + keyBytes.byteLength,
          ) as ArrayBuffer,
        });
      }
      const json = sub.toJSON();
      const endpoint = json.endpoint;
      const p256dh = json.keys?.p256dh;
      const authKey = json.keys?.auth;
      if (!endpoint || !p256dh || !authKey) {
        setError("Falha ao obter dados da assinatura.");
        return;
      }

      // 5) Persiste assinatura no servidor
      const subRes = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint, keys: { p256dh, auth: authKey } }),
      });
      if (!subRes.ok) {
        setError("Não foi possível registrar este dispositivo.");
        return;
      }

      // 6) Salva preferência do usuário (enabled=true + leadMinutes atual)
      await updateMyNotificationPrefs({ enabled: true, leadMinutes });
      setEnabled(true);
      setSavedMsg("Notificações ativadas neste dispositivo.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao ativar notificações.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable() {
    clearMessages();
    setBusy(true);
    try {
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          const sub = await reg.pushManager.getSubscription();
          if (sub) {
            await fetch("/api/push/subscribe", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ endpoint: sub.endpoint }),
            });
            await sub.unsubscribe();
          }
        }
      }
      await updateMyNotificationPrefs({ enabled: false, leadMinutes });
      setEnabled(false);
      setSavedMsg("Notificações desativadas.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao desativar notificações.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTestPush() {
    clearMessages();
    setTestingPush(true);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const data = await res.json() as {
        sent?: number;
        total?: number;
        error?: string;
        notification?: { id: string; title: string; message: string; link: string | null };
      };
      if (!res.ok || data.error) {
        setError(data.error ?? "Erro ao enviar notificação de teste.");
        return;
      }

      // Sinaliza o bell da topbar para atualizar imediatamente
      window.dispatchEvent(new CustomEvent("notifications:refresh"));

      // Tenta exibir diretamente via Service Worker (caminho mais confiável no Chrome)
      if (data.notification && "serviceWorker" in navigator && Notification.permission === "granted") {
        try {
          const reg = await navigator.serviceWorker.ready;
          await reg.showNotification(data.notification.title, {
            body: data.notification.message,
            icon: companyIconUrl,
            badge: "/icons/icon-192.png",
            tag: data.notification.id,
            data: { url: data.notification.link ?? "/dashboard/agenda" },
          });
          setSavedMsg("✅ Notificação criada e exibida! O badge na topbar também foi atualizado.");
          return;
        } catch (swErr) {
          const errMsg = swErr instanceof Error ? swErr.message : String(swErr);
          setError(`Push criado no banco (badge da topbar atualizado), mas o browser bloqueou a exibição popup: ${errMsg}. Verifique as configurações de notificação do Chrome e do sistema operacional.`);
          return;
        }
      }

      if (Notification.permission !== "granted") {
        setError(`Notificação criada no banco (badge da topbar atualizado), mas permissão de notificação está "${Notification.permission}". Reative as notificações para receber popups.`);
        return;
      }

      setSavedMsg("✅ Notificação criada — o badge na topbar foi atualizado.");
    } catch {
      setError("Erro de rede ao testar notificação.");
    } finally {
      setTestingPush(false);
    }
  }

  async function handleTestLocal() {
    clearMessages();
    setTestingLocal(true);
    try {
      if (!("serviceWorker" in navigator)) {
        setError("Este browser não suporta Service Worker.");
        return;
      }
      if (Notification.permission !== "granted") {
        setError(`Permissão de notificação: "${Notification.permission}". Reative as notificações primeiro.`);
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification("🔔 Teste local — Jurídico Online", {
        body: "Se apareceu, o Service Worker está funcionando corretamente.",
        icon: companyIconUrl,
        badge: "/icons/icon-192.png",
        tag: "local-test-" + Date.now(),
      });
      setSavedMsg("✅ Notificação local exibida com sucesso! O Service Worker está ativo.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`❌ Falha no teste local: ${msg}`);
    } finally {
      setTestingLocal(false);
    }
  }

  async function handleSavePrefs() {
    clearMessages();
    setSavingPrefs(true);
    try {
      await updateMyNotificationPrefs({ enabled, leadMinutes });
      setSavedMsg("Preferências salvas.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setSavingPrefs(false);
    }
  }

  const unsupported = permission === "unsupported";
  const denied = permission === "denied";

  function handlePermissionRestored() {
    if (typeof window !== "undefined" && "Notification" in window) {
      setPermission(Notification.permission);
    }
  }

  return (
    <>
      <PermissionDeniedModal
        open={showDeniedModal}
        onClose={() => setShowDeniedModal(false)}
        onPermissionRestored={handlePermissionRestored}
      />

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="mb-1 text-lg font-semibold text-slate-900 dark:text-white">Notificações</h2>
        <p className="mb-5 text-xs text-slate-400 dark:text-zinc-500">
          Receba alertas de compromissos no sino e como notificação do sistema operacional.
        </p>

        {/* Toggle */}
        <div className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">Notificações neste dispositivo</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              {unsupported
                ? "Seu navegador não oferece suporte a notificações push."
                : denied
                ? "A permissão está bloqueada para este site."
                : enabled
                ? "Você receberá alertas mesmo com o app em segundo plano."
                : "Permita notificações para que o sistema te avise antes dos compromissos."}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              aria-label={enabled ? "Desativar notificações" : "Ativar notificações"}
              disabled={busy || unsupported}
              onClick={denied ? () => setShowDeniedModal(true) : enabled ? handleDisable : handleEnable}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${
                enabled ? "bg-brand" : "bg-slate-300 dark:bg-zinc-700"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                  enabled ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
            {denied && (
              <button
                type="button"
                onClick={() => setShowDeniedModal(true)}
                className="text-xs font-medium text-amber-600 underline underline-offset-2 transition hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-300"
              >
                Ver como liberar
              </button>
            )}
          </div>
        </div>

        {/* Lead time */}
        <div className="mt-5">
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-zinc-400">
            Antecedência padrão
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {LEAD_OPTIONS.map((opt) => {
              const active = leadMinutes === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setLeadMinutes(opt.value)}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? "border-brand bg-brand/10 text-brand dark:bg-brand-500/15 dark:text-brand-300"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-600"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-slate-400 dark:text-zinc-500">
            Usado como padrão quando o compromisso não tem alarme próprio definido.
          </p>
        </div>

        {/* Mensagens */}
        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            {error}
          </div>
        )}
        {savedMsg && !error && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            {savedMsg}
          </div>
        )}

        <div className="mt-5 flex items-center justify-between gap-3 flex-wrap">
          {enabled && (
            <div className="flex gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleTestLocal}
                disabled={testingLocal || busy}
                title="Testa se o Service Worker consegue exibir notificação localmente, sem envolver servidores push"
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                {testingLocal ? "Testando SW…" : "🔔 Testar SW local"}
              </button>
              <button
                type="button"
                onClick={handleTestPush}
                disabled={testingPush || busy}
                title="Envia um push real pelo servidor e tenta exibir via Service Worker"
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                {testingPush ? "Enviando…" : "📡 Testar push completo"}
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={handleSavePrefs}
            disabled={savingPrefs || busy}
            className="ml-auto rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
          >
            {savingPrefs ? "Salvando..." : "Salvar antecedência"}
          </button>
        </div>
      </section>
    </>
  );
}

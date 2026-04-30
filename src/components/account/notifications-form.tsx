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

const UNBLOCK_STEPS: Record<BrowserId, string[]> = {
  chrome: [
    "Clique no ícone de cadeado (ou \"Não seguro\") à esquerda do endereço.",
    "Abra \"Configurações do site\" (ou \"Permissões\").",
    "Em \"Notificações\", selecione \"Permitir\".",
    "Volte aqui e clique em \"Verificar novamente\".",
  ],
  edge: [
    "Clique no ícone de cadeado à esquerda do endereço.",
    "Abra \"Permissões para este site\".",
    "Em \"Notificações\", selecione \"Permitir\".",
    "Volte aqui e clique em \"Verificar novamente\".",
  ],
  firefox: [
    "Clique no ícone de cadeado à esquerda do endereço.",
    "Em \"Permissões\", encontre \"Enviar notificações\".",
    "Clique no \"X\" para limpar a configuração e marque \"Permitir\".",
    "Volte aqui e clique em \"Verificar novamente\".",
  ],
  safari: [
    "Abra Safari → Ajustes (ou Preferências).",
    "Vá em \"Sites\" → \"Notificações\".",
    "Localize este site na lista e mude para \"Permitir\".",
    "Volte aqui e clique em \"Verificar novamente\".",
  ],
  outro: [
    "Abra as configurações de permissões do site no seu navegador.",
    "Localize \"Notificações\" e troque para \"Permitir\".",
    "Volte aqui e clique em \"Verificar novamente\".",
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

export function NotificationsForm({ initial }: { initial: Initial }) {
  const router = useRouter();

  const [enabled, setEnabled] = useState<boolean>(initial.enabled);
  const [leadMinutes, setLeadMinutes] = useState<number>(initial.leadMinutes);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [busy, setBusy] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPermission("unsupported");
      return;
    }
    setPermission(Notification.permission);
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
      // Navegador não deixa o site re-perguntar — usuário precisa liberar manualmente.
      // Apenas garantimos que o painel de instruções está visível.
      return;
    }
    setBusy(true);
    try {
      // 1) Permissão do navegador
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") {
        if (perm !== "denied") {
          setError("Permissão não concedida.");
        }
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
  const browser = useMemo(() => detectBrowser(), []);
  const browserLabel: Record<BrowserId, string> = {
    chrome: "Chrome",
    edge: "Edge",
    firefox: "Firefox",
    safari: "Safari",
    outro: "seu navegador",
  };

  function recheckPermission() {
    clearMessages();
    if (typeof window !== "undefined" && "Notification" in window) {
      setPermission(Notification.permission);
      if (Notification.permission !== "denied") {
        setSavedMsg("Permissão liberada. Toque em ativar para concluir.");
      }
    }
  }

  return (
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
              ? "A permissão está bloqueada para este site. Veja abaixo como liberar."
              : enabled
              ? "Você receberá alertas mesmo com o app em segundo plano."
              : "Permita notificações para que o sistema te avise antes dos compromissos."}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={enabled ? "Desativar notificações" : "Ativar notificações"}
          disabled={busy || unsupported || denied}
          onClick={enabled ? handleDisable : handleEnable}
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
      </div>

      {/* Painel de instruções quando o navegador bloqueou a permissão */}
      {denied && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
          <div className="flex items-start gap-3">
            <svg
              className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.8}
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m0 3.75h.008M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
            </svg>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                Como liberar no {browserLabel[browser]}
              </p>
              <p className="mt-0.5 text-xs text-amber-800/80 dark:text-amber-200/70">
                Por segurança, o navegador não deixa o site pedir a permissão de novo. Você precisa liberar manualmente:
              </p>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-amber-900 dark:text-amber-100">
                {UNBLOCK_STEPS[browser].map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
              <button
                type="button"
                onClick={recheckPermission}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 shadow-sm transition hover:bg-amber-100 dark:border-amber-500/40 dark:bg-zinc-900 dark:text-amber-200 dark:hover:bg-zinc-800"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992V4.356M2.985 19.644v-4.992h4.992m12.018-3.348a8.25 8.25 0 0 1-15.063 4.59l-1.95-1.95M2.985 9.348a8.25 8.25 0 0 1 15.063-4.59l1.95 1.95" />
                </svg>
                Já liberei, verificar novamente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lead time */}
      <div className="mt-5">
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-zinc-400">
          Avisar com antecedência de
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
          O lembrete é enviado uma vez, no intervalo escolhido antes do início do compromisso.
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

      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={handleSavePrefs}
          disabled={savingPrefs || busy}
          className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
        >
          {savingPrefs ? "Salvando..." : "Salvar antecedência"}
        </button>
      </div>
    </section>
  );
}

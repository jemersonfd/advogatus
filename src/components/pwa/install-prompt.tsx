"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isIOSDevice() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    // iPad OS 13+ reports itself as MacOS with touch
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [mode, setMode] = useState<"android" | "ios" | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [appName, setAppName] = useState("Jurídico Online");
  const [iconSrc, setIconSrc] = useState<string | null>(null);

  useEffect(() => {
    const isMobile = window.matchMedia("(max-width: 767px)").matches;
    if (!isMobile) return;

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    if (sessionStorage.getItem("pwa-prompt-dismissed")) return;

    // Lê manifest para pegar nome; extrai slug para montar URL do ícone correto
    async function loadManifestInfo() {
      const link = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
      if (!link) return;
      try {
        // Extrai slug da URL do manifest: /SLUG/manifest.json
        const match = link.href.match(/\/([^/]+)\/manifest\.json/);
        const slug = match?.[1];
        if (slug) {
          setIconSrc(`/api/pwa/icon?slug=${encodeURIComponent(slug)}&size=192`);
        }
        const res = await fetch(link.href);
        if (!res.ok) return;
        const json = await res.json();
        if (json.name) setAppName(json.name);
      } catch {
        // mantém fallback
      }
    }
    loadManifestInfo();

    if (isIOSDevice()) {
      // iOS não dispara beforeinstallprompt — mostra instrução manual após 2s
      const timer = setTimeout(() => setMode("ios"), 2000);
      return () => clearTimeout(timer);
    }

    // Android / Chrome Desktop
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setMode("android");
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  if (!mode || dismissed) return null;

  async function handleInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") setMode(null);
    setDeferredPrompt(null);
  }

  function handleDismiss() {
    sessionStorage.setItem("pwa-prompt-dismissed", "1");
    setDismissed(true);
  }

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 p-4" role="dialog" aria-label="Instalar aplicativo">
      <div className="flex flex-col gap-3 rounded-2xl bg-white px-4 py-4 shadow-2xl ring-1 ring-slate-200">

        {/* Linha superior: ícone + nome + botões */}
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 overflow-hidden rounded-xl">
            {iconSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={iconSrc} alt={appName} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-brand text-white">
                <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 2L2 7l10 5 10-5-10-5z" />
                  <path d="M2 17l10 5 10-5" />
                  <path d="M2 12l10 5 10-5" />
                </svg>
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900">Instalar {appName}</p>
            <p className="text-xs text-slate-500">Acesso rápido direto do celular</p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={handleDismiss}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
            >
              Agora não
            </button>
            {mode === "android" && (
              <button
                onClick={handleInstall}
                className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white"
              >
                Instalar
              </button>
            )}
          </div>
        </div>

        {/* Instruções iOS */}
        {mode === "ios" && (
          <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
            <span className="mt-0.5 text-lg leading-none" aria-hidden>
              {/* Ícone de compartilhamento do Safari */}
              <svg viewBox="0 0 24 24" className="h-5 w-5 text-brand" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                <polyline points="16 6 12 2 8 6" />
                <line x1="12" y1="2" x2="12" y2="15" />
              </svg>
            </span>
            <p className="text-xs text-slate-600 leading-relaxed">
              No Safari, toque em{" "}
              <strong className="font-semibold text-slate-800">Compartilhar</strong>
              {" → "}
              <strong className="font-semibold text-slate-800">Ver Mais</strong>
              {" → "}
              <strong className="font-semibold text-slate-800">Adicionar à Tela Inicial</strong>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

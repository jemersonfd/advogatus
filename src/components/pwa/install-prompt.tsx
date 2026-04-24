"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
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

    // Lê o manifest da página para pegar o nome e ícone do escritório
    async function loadManifestInfo() {
      const link = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
      if (!link) return;
      try {
        const res = await fetch(link.href);
        if (!res.ok) return;
        const json = await res.json();
        if (json.name) setAppName(json.name);
        const firstIcon = json.icons?.[0]?.src as string | undefined;
        if (firstIcon) setIconSrc(firstIcon);
      } catch {
        // mantém fallback
      }
    }
    loadManifestInfo();

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };

    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  if (!visible || dismissed) return null;

  async function handleInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") setVisible(false);
    setDeferredPrompt(null);
  }

  function handleDismiss() {
    sessionStorage.setItem("pwa-prompt-dismissed", "1");
    setDismissed(true);
  }

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 p-4" role="dialog" aria-label="Instalar aplicativo">
      <div className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-2xl ring-1 ring-slate-200">
        {/* Ícone do app */}
        <div className="flex h-12 w-12 shrink-0 overflow-hidden rounded-xl">
          {iconSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={iconSrc} alt={appName} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-brand text-white">
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2L2 7l10 5 10-5-10-5z"/>
                <path d="M2 17l10 5 10-5"/>
                <path d="M2 12l10 5 10-5"/>
              </svg>
            </div>
          )}
        </div>

        {/* Texto */}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">Instalar {appName}</p>
          <p className="text-xs text-slate-500">Acesso rápido direto do celular</p>
        </div>

        {/* Ações */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={handleDismiss}
            className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
          >
            Agora não
          </button>
          <button
            onClick={handleInstall}
            className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800"
          >
            Instalar
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState, useTransition, useRef } from "react";
import { useRouter } from "next/navigation";
import { buildPalette, isValidHex, isValidColor, extractBrandHex } from "@/lib/theme";
import { saveCompanyTheme, saveCompanyLogo } from "@/app/actions/theme";

const PRESET_COLORS = [
  { label: "Azul-marinho (padrão)", value: "#1a4f7e" },
  { label: "Índigo", value: "#4338ca" },
  { label: "Roxo", value: "#7c3aed" },
  { label: "Rosa", value: "#be185d" },
  { label: "Teal", value: "#0f766e" },
  { label: "Verde", value: "#15803d" },
  { label: "Laranja", value: "#c2410c" },
  { label: "Ardósia escura", value: "#334155" },
  { label: "Preto + Dourado", value: "#1a1a1a|#c8a877" },
];

const DEFAULT_COLOR = "#1a4f7e";

type Company = { id: string; name: string; primaryColor: string | null; logoUrl: string | null };

type Props = {
  companies: Company[];
  selectedCompanyId: string | null;
  currentColor: string | null;
  currentLogoUrl: string | null;
  isAdmin: boolean;
};

/** Swatch visual para presets — mostra split diagonal para temas duplos */
function PresetSwatch({ value, selected }: { value: string; selected: boolean }) {
  const isDual = value.includes("|");
  const [sidebarHex, brandHex] = isDual ? value.split("|") : [value, value];

  const base =
    "h-9 w-9 rounded-xl border-2 transition-all " +
    (selected
      ? "border-slate-900 scale-110 shadow-md"
      : "border-transparent hover:border-slate-400 hover:scale-105");

  if (isDual) {
    return (
      <div
        className={base}
        style={{
          background: `linear-gradient(135deg, ${sidebarHex} 50%, ${brandHex} 50%)`,
        }}
      />
    );
  }

  return <div className={base} style={{ background: value }} />;
}

export function AparenciaForm({ companies, selectedCompanyId: initialCompanyId, currentColor, currentLogoUrl, isAdmin }: Props) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [companyId, setCompanyId] = useState(initialCompanyId ?? "");
  const [color, setColor] = useState(currentColor ?? DEFAULT_COLOR);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Logo state
  const [logoUrl, setLogoUrl] = useState<string | null>(currentLogoUrl);
  const [logoPreview, setLogoPreview] = useState<string | null>(currentLogoUrl);
  const [logoPending, startLogoTransition] = useTransition();
  const [logoSaved, setLogoSaved] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  const isDualColor = color.includes("|");
  const brandHex = extractBrandHex(isValidColor(color) ? color : DEFAULT_COLOR);
  const previewColor = isValidHex(brandHex) ? brandHex : DEFAULT_COLOR;
  const palette = buildPalette(isValidColor(color) ? color : DEFAULT_COLOR);

  function handleCompanyChange(id: string) {
    setCompanyId(id);
    const company = companies.find((c) => c.id === id);
    setColor(company?.primaryColor ?? DEFAULT_COLOR);
    const logo = company?.logoUrl ?? null;
    setLogoUrl(logo);
    setLogoPreview(logo);
    setSaved(false);
    setError(null);
    setLogoSaved(false);
    setLogoError(null);
  }

  function handleSave() {
    setSaved(false);
    setError(null);
    startTransition(async () => {
      const res = await saveCompanyTheme(companyId, color);
      if (res.success) {
        setSaved(true);
        router.refresh();
      } else {
        setError(res.error ?? "Erro ao salvar.");
      }
    });
  }

  function handleReset() {
    setSaved(false);
    setError(null);
    startTransition(async () => {
      const res = await saveCompanyTheme(companyId, null);
      if (res.success) {
        setColor(DEFAULT_COLOR);
        setSaved(true);
        router.refresh();
      } else {
        setError(res.error ?? "Erro ao restaurar.");
      }
    });
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setLogoError("Selecione um arquivo de imagem (PNG, JPG, SVG, etc.).");
      return;
    }
    if (file.size > 10_000_000) {
      setLogoError("A imagem deve ter no máximo 10 MB.");
      return;
    }

    setLogoError(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      setLogoPreview(dataUrl);
    };
    reader.readAsDataURL(file);
  }

  function handleLogoSave() {
    setLogoSaved(false);
    setLogoError(null);
    startLogoTransition(async () => {
      try {
        const res = await saveCompanyLogo(companyId, logoPreview);
        if (res.success) {
          setLogoUrl(logoPreview);
          setLogoSaved(true);
          router.refresh();
        } else {
          setLogoError(res.error ?? "Erro ao salvar logo.");
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("Body exceeded") || msg.includes("413")) {
          setLogoError("Imagem muito grande para enviar. Reduza o tamanho e tente novamente.");
        } else {
          setLogoError("Erro inesperado ao salvar logo. Tente novamente.");
        }
      }
    });
  }

  function handleLogoRemove() {
    setLogoSaved(false);
    setLogoError(null);
    startLogoTransition(async () => {
      try {
        const res = await saveCompanyLogo(companyId, null);
        if (res.success) {
          setLogoUrl(null);
          setLogoPreview(null);
          setLogoSaved(true);
          if (fileInputRef.current) fileInputRef.current.value = "";
          router.refresh();
        } else {
          setLogoError(res.error ?? "Erro ao remover logo.");
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setLogoError(msg || "Erro ao remover logo.");
      }
    });
  }

  const logoChanged = logoPreview !== logoUrl;

  const shades: { label: string; key: keyof typeof palette }[] = [
    { label: "50",  key: "brand50"  },
    { label: "100", key: "brand100" },
    { label: "200", key: "brand200" },
    { label: "300", key: "brand300" },
    { label: "400", key: "brand400" },
    { label: "500", key: "brand500" },
    { label: "600", key: "brand600" },
    { label: "700", key: "brand700" },
    { label: "800", key: "brand800" },
    { label: "900", key: "brand900" },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Empresa selector (admin only) */}
      {isAdmin && companies.length > 1 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-widest text-slate-500">
            Escritório
          </label>
          <select
            value={companyId}
            onChange={(e) => handleCompanyChange(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
      )}

      {/* ── Logo ── */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-1 text-lg font-semibold text-slate-900">Logo do escritório</h2>
        <p className="mb-5 text-xs text-slate-400">
          Aparece no canto superior esquerdo da barra lateral. PNG, JPG ou SVG. Máx. 1,5 MB.
        </p>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          {/* Preview */}
          <div
            className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-sm"
            style={{ background: palette.sidebarGradient }}
          >
            {logoPreview ? (
              <img
                src={logoPreview}
                alt="Logo"
                className="h-full w-full object-contain p-1.5"
              />
            ) : (
              <PlaceholderLogoIcon />
            )}
          </div>

          {/* Controls */}
          <div className="flex flex-1 flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={logoPending || !companyId}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
              >
                <UploadIcon />
                {logoPreview ? "Trocar logo" : "Carregar logo"}
              </button>

              {logoPreview && (
                <button
                  type="button"
                  onClick={handleLogoRemove}
                  disabled={logoPending || !companyId}
                  className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-100 disabled:opacity-50"
                >
                  <TrashIcon />
                  Remover
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />

            {logoChanged && (
              <button
                type="button"
                onClick={handleLogoSave}
                disabled={logoPending || !companyId}
                className="w-fit rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-50"
              >
                {logoPending ? "Salvando…" : "Salvar logo"}
              </button>
            )}

            {logoError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{logoError}</p>
            )}
            {logoSaved && (
              <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-700">Logo atualizada com sucesso!</p>
            )}
          </div>
        </div>
      </div>

      {/* Color picker */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">Cor primária</h2>

        {/* Presets */}
        <div className="mb-5">
          <p className="mb-2 text-xs font-medium text-slate-500">Cores pré-definidas</p>
          <div className="flex flex-wrap gap-2">
            {PRESET_COLORS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                title={preset.label}
                onClick={() => { setColor(preset.value); setSaved(false); }}
                className="flex-shrink-0"
              >
                <PresetSwatch
                  value={preset.value}
                  selected={color.toLowerCase() === preset.value.toLowerCase()}
                />
              </button>
            ))}
          </div>
          {(() => {
            const active = PRESET_COLORS.find((p) => p.value.toLowerCase() === color.toLowerCase());
            return active ? (
              <p className="mt-2 text-xs text-slate-500">{active.label}</p>
            ) : null;
          })()}
        </div>

        {isDualColor ? (
          <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
            <div
              className="h-8 w-8 rounded-lg border border-slate-200"
              style={{ background: `linear-gradient(135deg, ${color.split("|")[0]} 50%, ${color.split("|")[1]} 50%)` }}
            />
            <div>
              <p className="text-sm font-semibold text-slate-700">Tema Preto + Dourado</p>
              <p className="text-xs text-slate-400">
                Sidebar <span className="font-mono">{color.split("|")[0]}</span>
                {" · "}
                Destaque <span className="font-mono">{color.split("|")[1]}</span>
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-4">
            <div className="relative">
              <input
                type="color"
                value={isValidHex(color) ? color : DEFAULT_COLOR}
                onChange={(e) => { setColor(e.target.value); setSaved(false); }}
                className="h-12 w-16 cursor-pointer rounded-xl border border-slate-200 bg-transparent p-1 shadow-sm"
                title="Escolher cor personalizada"
              />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 mb-0.5">Hex</p>
              <input
                type="text"
                value={color}
                onChange={(e) => {
                  const v = e.target.value;
                  if (/^#?[0-9a-fA-F]{0,6}$/.test(v)) {
                    setColor(v.startsWith("#") ? v : "#" + v);
                    setSaved(false);
                  }
                }}
                maxLength={7}
                className="w-28 rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                placeholder="#1a4f7e"
              />
            </div>
            <div
              className="h-12 w-12 rounded-xl border border-slate-200 shadow-sm"
              style={{ background: previewColor }}
              title="Pré-visualização"
            />
          </div>
        )}
      </div>

      {/* Palette preview */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">Paleta gerada</h2>
        <div className="flex overflow-hidden rounded-xl border border-slate-200">
          {shades.map(({ label, key }) => (
            <div key={key} className="flex-1 flex flex-col items-center gap-1 py-3" style={{ background: palette[key] }}>
              <span
                className="text-[9px] font-bold"
                style={{ color: parseInt(label) < 500 ? "#374151" : "#f9fafb" }}
              >
                {label}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-slate-400">
          Tons gerados automaticamente a partir da cor de destaque escolhida.
        </p>
      </div>

      {/* Sidebar preview */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">Pré-visualização da barra lateral</h2>
        <div
          className="h-16 w-full rounded-xl border border-slate-200 shadow-inner"
          style={{ background: palette.sidebarGradient }}
        />
        <p className="mt-2 text-[11px] text-slate-400">
          O gradiente da barra lateral é derivado da cor selecionada.
        </p>
      </div>

      {/* Actions */}
      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}
      {saved && (
        <p className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          Tema aplicado com sucesso!
        </p>
      )}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={isPending || !companyId || !isValidColor(color)}
          className="rounded-xl bg-brand px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-50"
        >
          {isPending ? "Salvando…" : "Salvar tema"}
        </button>
        <button
          type="button"
          onClick={handleReset}
          disabled={isPending || !companyId}
          className="rounded-xl border border-slate-200 bg-white px-6 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
        >
          Restaurar padrão
        </button>
      </div>
    </div>
  );
}

function UploadIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

function PlaceholderLogoIcon() {
  return (
    <svg className="h-8 w-8 text-white/40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M3 9l4-4 4 4 4-4 4 4" />
      <circle cx="8.5" cy="14.5" r="1.5" />
      <path d="M21 15l-5-5-5 5" />
    </svg>
  );
}

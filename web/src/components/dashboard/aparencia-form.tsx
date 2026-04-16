"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { buildPalette, isValidHex, isValidColor, extractBrandHex } from "@/lib/theme";
import { saveCompanyTheme } from "@/app/actions/theme";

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

type Company = { id: string; name: string; primaryColor: string | null };

type Props = {
  companies: Company[];
  selectedCompanyId: string | null;
  currentColor: string | null;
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

export function AparenciaForm({ companies, selectedCompanyId: initialCompanyId, currentColor, isAdmin }: Props) {
  const router = useRouter();
  const [companyId, setCompanyId] = useState(initialCompanyId ?? "");
  const [color, setColor] = useState(currentColor ?? DEFAULT_COLOR);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isDualColor = color.includes("|");
  const brandHex = extractBrandHex(isValidColor(color) ? color : DEFAULT_COLOR);
  const previewColor = isValidHex(brandHex) ? brandHex : DEFAULT_COLOR;
  const palette = buildPalette(isValidColor(color) ? color : DEFAULT_COLOR);

  function handleCompanyChange(id: string) {
    setCompanyId(id);
    const company = companies.find((c) => c.id === id);
    setColor(company?.primaryColor ?? DEFAULT_COLOR);
    setSaved(false);
    setError(null);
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
          {/* Label do preset selecionado */}
          {(() => {
            const active = PRESET_COLORS.find((p) => p.value.toLowerCase() === color.toLowerCase());
            return active ? (
              <p className="mt-2 text-xs text-slate-500">{active.label}</p>
            ) : null;
          })()}
        </div>

        {/* Custom picker — apenas para cores simples */}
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

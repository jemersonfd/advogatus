/** Utilitário de tema por empresa: hex → paleta HSL de 9 tons + gradiente sidebar */

/** Converte hex (#rrggbb) para [h, s, l] onde h ∈ [0,360), s ∈ [0,100], l ∈ [0,100] */
function hexToHsl(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  if (max === min) return [0, 0, l * 100];

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h / 6) * 360;

  return [h, s * 100, l * 100];
}

/** Formata uma cor HSL como string CSS */
function hsl(h: number, s: number, l: number): string {
  return `hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%)`;
}

export interface ThemePalette {
  brand: string;
  brand50: string;
  brand100: string;
  brand200: string;
  brand300: string;
  brand400: string;
  brand500: string;
  brand600: string;
  brand700: string;
  brand800: string;
  brand900: string;
  sidebarGradientLight: string;
  sidebarGradient: string;
  /** Dark mode surface colors — derived from sidebarHex, injected as --color-darkbg/darkpanel/darkline */
  darkbg: string;
  darkpanel: string;
  darkline: string;
}

const DEFAULT_HEX = "#1a4f7e";

/**
 * Analisa o valor armazenado no banco.
 * Formato simples: "#rrggbb" → mesmo hex para sidebar e brand.
 * Formato composto: "#rrggbb|#rrggbb" → [sidebarHex, brandHex].
 */
function parseColorValue(raw: string): { sidebarHex: string; brandHex: string } {
  if (raw.includes("|")) {
    const [sidebar, brand] = raw.split("|");
    return { sidebarHex: sidebar, brandHex: brand };
  }
  return { sidebarHex: raw, brandHex: raw };
}

/**
 * Recebe um hex de cor primária (ou null para padrão) e retorna
 * a paleta completa de tons e o gradiente da sidebar.
 *
 * Suporta formato composto "#sidebarHex|#brandHex" para temas duais.
 */
export function buildPalette(primaryColor: string | null): ThemePalette {
  const raw = primaryColor ?? DEFAULT_HEX;
  const { sidebarHex, brandHex } = parseColorValue(raw);

  const [h, s] = hexToHsl(brandHex);
  const [sh, ss, sl] = hexToHsl(sidebarHex);

  // Sidebar gradient: usa o hue/saturation do sidebarHex em lightness bem escura
  const sidebarL1 = Math.min(sl + 4, 18);
  const sidebarL2 = Math.max(sl - 2, 0);

  // Dark mode surface colors derived from sidebar hue — desaturated slightly for content areas
  const sDarkSat = ss * 0.65;

  return {
    brand:    hsl(h, s, 44),
    brand50:  hsl(h, Math.min(s * 0.25, 100), 97),
    brand100: hsl(h, Math.min(s * 0.4, 100),  92),
    brand200: hsl(h, Math.min(s * 0.55, 100), 84),
    brand300: hsl(h, Math.min(s * 0.7, 100),  74),
    brand400: hsl(h, Math.min(s * 0.85, 100), 63),
    brand500: hsl(h, s,                        53),
    brand600: hsl(h, s,                        44),
    brand700: hsl(h, s,                        36),
    brand800: hsl(h, Math.min(s * 0.9, 100),  26),
    brand900: hsl(h, Math.min(s * 0.8, 100),  16),
    sidebarGradientLight: `linear-gradient(180deg, ${hsl(sh, ss, Math.min(sl + 28, 42))} 0%, ${hsl(sh, ss, Math.min(sl + 18, 30))} 100%)`,
    sidebarGradient: `linear-gradient(160deg, ${hsl(sh, ss, sidebarL1)} 0%, ${hsl(sh, ss, sidebarL2)} 100%)`,
    darkbg:    hsl(sh, sDarkSat,  8),
    darkpanel: hsl(sh, sDarkSat, 13),
    darkline:  hsl(sh, sDarkSat, 19),
  };
}

/**
 * Retorna a string CSS com as variáveis de marca para injeção via <style> tag.
 * Quando primaryColor é null, retorna string vazia (usa variáveis do globals.css).
 */
export function buildThemeCss(primaryColor: string | null): string {
  if (!primaryColor) return "";

  const p = buildPalette(primaryColor);

  return `
:root {
  --color-brand: ${p.brand};
  --color-brand-900: ${p.brand900};
  --color-brand-800: ${p.brand800};
  --color-brand-700: ${p.brand700};
  --color-brand-600: ${p.brand600};
  --color-brand-500: ${p.brand500};
  --color-brand-400: ${p.brand400};
  --color-brand-300: ${p.brand300};
  --color-brand-200: ${p.brand200};
  --color-brand-100: ${p.brand100};
  --color-brand-50: ${p.brand50};
}
`.trim();
}

/** Valida formato hex simples #rrggbb */
export function isValidHex(hex: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(hex);
}

/** Valida cor: aceita hex simples (#rrggbb) ou composto (#rrggbb|#rrggbb) */
export function isValidColor(val: string): boolean {
  if (isValidHex(val)) return true;
  const parts = val.split("|");
  return parts.length === 2 && isValidHex(parts[0]) && isValidHex(parts[1]);
}

/** Extrai a cor de brand de um valor de cor (simples ou composto) */
export function extractBrandHex(val: string): string {
  if (val.includes("|")) return val.split("|")[1];
  return val;
}

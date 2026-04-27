/** Chaves persistidas em `User.agendaColor` — apenas tons suaves para a agenda. */
export const AGENDA_USER_COLOR_KEYS = [
  "sky",
  "mint",
  "rose",
  "peach",
  "lilac",
  "sand",
  "mist",
] as const;

export type AgendaUserColorKey = (typeof AGENDA_USER_COLOR_KEYS)[number];

export function isAgendaUserColorKey(s: string): s is AgendaUserColorKey {
  return (AGENDA_USER_COLOR_KEYS as readonly string[]).includes(s);
}

export const AGENDA_USER_COLOR_LABELS: Record<AgendaUserColorKey, string> = {
  sky: "Azul céu",
  mint: "Menta",
  rose: "Rosa",
  peach: "Pêssego",
  lilac: "Lilás",
  sand: "Areia",
  mist: "Névoa",
};

/** Amostra circular no formulário de usuário. */
export const AGENDA_USER_COLOR_SWATCH: Record<AgendaUserColorKey, string> = {
  sky: "bg-sky-300 ring-sky-400/50 dark:bg-sky-500 dark:ring-sky-400/40",
  mint: "bg-emerald-300 ring-emerald-400/50 dark:bg-emerald-500 dark:ring-emerald-400/40",
  rose: "bg-rose-300 ring-rose-400/50 dark:bg-rose-500 dark:ring-rose-400/40",
  peach: "bg-orange-300 ring-orange-400/50 dark:bg-orange-500 dark:ring-orange-400/40",
  lilac: "bg-violet-300 ring-violet-400/50 dark:bg-violet-500 dark:ring-violet-400/40",
  sand: "bg-amber-300 ring-amber-400/50 dark:bg-amber-500 dark:ring-amber-400/40",
  mist: "bg-slate-300 ring-slate-400/50 dark:bg-zinc-500 dark:ring-zinc-400/40",
};

/** Classes do card na grade semanal / diária (fundo + borda esquerda colorida). */
export function agendaEventCardClasses(colorKey: string | null | undefined): string {
  const key = colorKey && isAgendaUserColorKey(colorKey) ? colorKey : "default";
  switch (key) {
    case "sky":
      return "bg-sky-100 border-sky-300 border-l-4 shadow-sm dark:bg-sky-900/50 dark:border-sky-500";
    case "mint":
      return "bg-emerald-100 border-emerald-300 border-l-4 shadow-sm dark:bg-emerald-900/50 dark:border-emerald-500";
    case "rose":
      return "bg-rose-100 border-rose-300 border-l-4 shadow-sm dark:bg-rose-900/50 dark:border-rose-500";
    case "peach":
      return "bg-orange-100 border-orange-300 border-l-4 shadow-sm dark:bg-orange-900/50 dark:border-orange-500";
    case "lilac":
      return "bg-violet-100 border-violet-300 border-l-4 shadow-sm dark:bg-violet-900/50 dark:border-violet-500";
    case "sand":
      return "bg-amber-100 border-amber-300 border-l-4 shadow-sm dark:bg-amber-900/50 dark:border-amber-500";
    case "mist":
      return "bg-slate-100 border-slate-400 border-l-4 shadow-sm dark:bg-zinc-700/60 dark:border-zinc-400";
    default:
      return "bg-brand-100 border-brand-500 border-l-4 shadow-sm dark:bg-brand-900/50 dark:border-brand-400";
  }
}

/** Tons para horário / título dentro do card (contraste com o fundo suave). */
export function agendaEventTimeClasses(colorKey: string | null | undefined): string {
  const key = colorKey && isAgendaUserColorKey(colorKey) ? colorKey : "default";
  switch (key) {
    case "sky":
      return "text-sky-800 dark:text-sky-200";
    case "mint":
      return "text-emerald-800 dark:text-emerald-200";
    case "rose":
      return "text-rose-800 dark:text-rose-200";
    case "peach":
      return "text-orange-800 dark:text-orange-200";
    case "lilac":
      return "text-violet-800 dark:text-violet-200";
    case "sand":
      return "text-amber-900 dark:text-amber-200";
    case "mist":
      return "text-slate-700 dark:text-zinc-200";
    default:
      return "text-brand-700 dark:text-brand-200";
  }
}

export function agendaEventTitleClasses(colorKey: string | null | undefined): string {
  const key = colorKey && isAgendaUserColorKey(colorKey) ? colorKey : "default";
  switch (key) {
    case "sky":
      return "text-sky-950 dark:text-white";
    case "mint":
      return "text-emerald-950 dark:text-white";
    case "rose":
      return "text-rose-950 dark:text-white";
    case "peach":
      return "text-orange-950 dark:text-white";
    case "lilac":
      return "text-violet-950 dark:text-white";
    case "sand":
      return "text-amber-950 dark:text-white";
    case "mist":
      return "text-slate-900 dark:text-white";
    default:
      return "text-slate-900 dark:text-white";
  }
}

export function agendaEventMetaClasses(colorKey: string | null | undefined): string {
  const key = colorKey && isAgendaUserColorKey(colorKey) ? colorKey : "default";
  switch (key) {
    case "sky":
      return "text-sky-700 dark:text-sky-300";
    case "mint":
      return "text-emerald-700 dark:text-emerald-300";
    case "rose":
      return "text-rose-700 dark:text-rose-300";
    case "peach":
      return "text-orange-700 dark:text-orange-300";
    case "lilac":
      return "text-violet-700 dark:text-violet-300";
    case "sand":
      return "text-amber-800 dark:text-amber-300";
    case "mist":
      return "text-slate-600 dark:text-zinc-400";
    default:
      return "text-brand-700 dark:text-brand-200";
  }
}

/** Botões compactos na visão mês. */
export function agendaMonthCellButtonClasses(colorKey: string | null | undefined): string {
  const key = colorKey && isAgendaUserColorKey(colorKey) ? colorKey : "default";
  switch (key) {
    case "sky":
      return "bg-sky-200 text-sky-950 dark:bg-sky-800/70 dark:text-sky-100";
    case "mint":
      return "bg-emerald-200 text-emerald-950 dark:bg-emerald-800/70 dark:text-emerald-100";
    case "rose":
      return "bg-rose-200 text-rose-950 dark:bg-rose-800/70 dark:text-rose-100";
    case "peach":
      return "bg-orange-200 text-orange-950 dark:bg-orange-800/70 dark:text-orange-100";
    case "lilac":
      return "bg-violet-200 text-violet-950 dark:bg-violet-800/70 dark:text-violet-100";
    case "sand":
      return "bg-amber-200 text-amber-950 dark:bg-amber-800/70 dark:text-amber-100";
    case "mist":
      return "bg-slate-300 text-slate-900 dark:bg-zinc-600/80 dark:text-zinc-100";
    default:
      return "bg-brand-200 text-brand-900 dark:bg-brand-900/60 dark:text-brand-100";
  }
}

export function agendaMonthCellTimeClasses(colorKey: string | null | undefined): string {
  const key = colorKey && isAgendaUserColorKey(colorKey) ? colorKey : "default";
  switch (key) {
    case "sky":
      return "text-sky-700 dark:text-sky-300";
    case "mint":
      return "text-emerald-700 dark:text-emerald-300";
    case "rose":
      return "text-rose-700 dark:text-rose-300";
    case "peach":
      return "text-orange-700 dark:text-orange-300";
    case "lilac":
      return "text-violet-700 dark:text-violet-300";
    case "sand":
      return "text-amber-800 dark:text-amber-300";
    case "mist":
      return "text-slate-600 dark:text-zinc-400";
    default:
      return "text-brand-700 dark:text-brand-300";
  }
}

/**
 * Classes para o chip de filtro de membro na barra da agenda.
 * Retorna classes para o chip e para o avatar (bolinha) dentro do chip.
 */
export function agendaChipClasses(
  colorKey: string | null | undefined,
  active: boolean
): { chip: string; dot: string } {
  const key = colorKey && isAgendaUserColorKey(colorKey) ? colorKey : "default";

  if (active) {
    const chipActive: Record<string, string> = {
      sky: "bg-sky-500 text-white",
      mint: "bg-emerald-500 text-white",
      rose: "bg-rose-500 text-white",
      peach: "bg-orange-500 text-white",
      lilac: "bg-violet-500 text-white",
      sand: "bg-amber-500 text-white",
      mist: "bg-slate-500 text-white",
      default: "bg-brand text-white",
    };
    return {
      chip: chipActive[key] ?? chipActive.default,
      dot: "bg-white/30 text-white",
    };
  }

  const dotInactive: Record<string, string> = {
    sky: "bg-sky-300 text-sky-800",
    mint: "bg-emerald-300 text-emerald-800",
    rose: "bg-rose-300 text-rose-800",
    peach: "bg-orange-300 text-orange-800",
    lilac: "bg-violet-300 text-violet-800",
    sand: "bg-amber-300 text-amber-800",
    mist: "bg-slate-300 text-slate-700",
    default: "bg-brand-200 text-brand-800",
  };
  return {
    chip: "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700",
    dot: dotInactive[key] ?? dotInactive.default,
  };
}

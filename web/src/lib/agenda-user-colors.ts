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

/** Classes do card na grade / mês (borda + fundo + texto). */
export function agendaEventCardClasses(colorKey: string | null | undefined): string {
  const key = colorKey && isAgendaUserColorKey(colorKey) ? colorKey : "default";
  switch (key) {
    case "sky":
      return "border-sky-200/90 bg-sky-50/95 shadow-sm dark:border-sky-700/70 dark:bg-sky-950/75";
    case "mint":
      return "border-emerald-200/90 bg-emerald-50/95 shadow-sm dark:border-emerald-700/70 dark:bg-emerald-950/75";
    case "rose":
      return "border-rose-200/90 bg-rose-50/95 shadow-sm dark:border-rose-700/70 dark:bg-rose-950/75";
    case "peach":
      return "border-orange-200/85 bg-orange-50/95 shadow-sm dark:border-orange-700/65 dark:bg-orange-950/70";
    case "lilac":
      return "border-violet-200/90 bg-violet-50/95 shadow-sm dark:border-violet-700/70 dark:bg-violet-950/75";
    case "sand":
      return "border-amber-200/85 bg-amber-50/95 shadow-sm dark:border-amber-700/65 dark:bg-amber-950/70";
    case "mist":
      return "border-slate-200/90 bg-slate-100/95 shadow-sm dark:border-zinc-600/80 dark:bg-zinc-800/85";
    default:
      return "border-blue-200 bg-blue-50/95 shadow-sm dark:border-blue-900/60 dark:bg-blue-950/80";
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
      return "text-blue-900 dark:text-blue-100";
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
      return "text-sky-700/90 dark:text-sky-300/90";
    case "mint":
      return "text-emerald-700/90 dark:text-emerald-300/90";
    case "rose":
      return "text-rose-700/90 dark:text-rose-300/90";
    case "peach":
      return "text-orange-700/90 dark:text-orange-300/90";
    case "lilac":
      return "text-violet-700/90 dark:text-violet-300/90";
    case "sand":
      return "text-amber-800/90 dark:text-amber-300/90";
    case "mist":
      return "text-slate-600 dark:text-zinc-400";
    default:
      return "text-slate-600 dark:text-zinc-400";
  }
}

/** Botões compactos na visão mês. */
export function agendaMonthCellButtonClasses(colorKey: string | null | undefined): string {
  const key = colorKey && isAgendaUserColorKey(colorKey) ? colorKey : "default";
  switch (key) {
    case "sky":
      return "bg-sky-100/90 text-sky-950 dark:bg-sky-900/60 dark:text-sky-100";
    case "mint":
      return "bg-emerald-100/90 text-emerald-950 dark:bg-emerald-900/60 dark:text-emerald-100";
    case "rose":
      return "bg-rose-100/90 text-rose-950 dark:bg-rose-900/60 dark:text-rose-100";
    case "peach":
      return "bg-orange-100/90 text-orange-950 dark:bg-orange-900/60 dark:text-orange-100";
    case "lilac":
      return "bg-violet-100/90 text-violet-950 dark:bg-violet-900/60 dark:text-violet-100";
    case "sand":
      return "bg-amber-100/90 text-amber-950 dark:bg-amber-900/60 dark:text-amber-100";
    case "mist":
      return "bg-slate-200/90 text-slate-900 dark:bg-zinc-700/80 dark:text-zinc-100";
    default:
      return "bg-slate-100 text-slate-900 dark:bg-zinc-800 dark:text-zinc-100";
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
      return "text-slate-500 dark:text-zinc-500";
  }
}

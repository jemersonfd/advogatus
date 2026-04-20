export type TaskStatus = "PLANNED" | "READY" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH";

export type ColumnSetting = {
  status: TaskStatus;
  label: string;
  hidden: boolean;
};

export const DEFAULT_COLUMNS: { key: TaskStatus; label: string; color: string }[] = [
  { key: "PLANNED",     label: "Planejadas",   color: "bg-slate-100 text-slate-600" },
  { key: "READY",       label: "Prontas",      color: "bg-blue-50 text-blue-700" },
  { key: "IN_PROGRESS", label: "Em execução",  color: "bg-amber-50 text-amber-700" },
  { key: "IN_REVIEW",   label: "Em revisão",   color: "bg-purple-50 text-purple-700" },
  { key: "DONE",        label: "Finalizada",   color: "bg-emerald-50 text-emerald-700" },
];

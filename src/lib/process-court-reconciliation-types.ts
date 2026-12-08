/** Serializable contract shared by server actions and the authenticated upload UI. */
export type CourtProcessChoice =
  | { action: "NEW" }
  | { action: "COMPLEMENT"; processId: string }
  | { action: "TRAMITATION"; processId: string }
  | { action: "FILE"; rowNumber: number; relation: "COMPLEMENT" | "TRAMITATION" };
export type CourtProcessChoiceInput = { rowNumber: number; choice: CourtProcessChoice };
export type CourtReconciliationTarget = {
  id: string; title: string; grade: string | null; groupId: string | null; movements: number;
};
export type CourtReconciliationRow = {
  rowNumber: number; cnj: string; sourceGrade: string | null;
  targets: CourtReconciliationTarget[];
  fileTargets: { rowNumber: number; grade: string | null; title: string | null }[];
  suggestion: CourtProcessChoice | null;
  reason: string;
};
export type CourtReconciliationPreview = {
  rows: CourtReconciliationRow[];
  summary: { newCases: number; complements: number; tramitations: number; needsResolution: number };
};
/** Server-signed source topology; allows references to earlier included rows across chunks. */
export type CourtReconciliationSource = {
  rowNumber: number; cnj: string; grade: string | null; included: boolean;
};

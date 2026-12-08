export type ProcessGroupKind = "TRAMITATION" | "OVERLAP";
export type ProcessGroupMember = {
  id: string; title: string; number: string | null; tribunal: string | null;
  grade: string | null; caseClass: string | null;
  label: string; kind: ProcessGroupKind | null;
  movements: number; hearings: number; documents: number;
  clientName: string | null; responsibleNames: string[];
  groupId: string | null; reason?: string;
};
export type ProcessGroupingData = {
  anchor: ProcessGroupMember;
  group: { id: string; title: string; revision: string; members: ProcessGroupMember[] } | null;
};
export type SaveProcessGroupInput = {
  anchorProcessId: string;
  expectedGroupId: string | null;
  expectedRevision: string | null;
  title: string;
  members: { processId: string; label: string; kind: ProcessGroupKind }[];
};

export function judicialGrade(value: unknown): string | null {
  const v = String(value ?? "").trim().toUpperCase();
  if (/^(G1|1|1[º°]?\s*(GRAU|INST[ÂA]NCIA))$/.test(v)) return "1º grau";
  if (/^(G2|2|2[º°]?\s*(GRAU|INST[ÂA]NCIA))$/.test(v)) return "2º grau";
  if (/^(SUP|SUPERIOR|TRIBUNAL SUPERIOR)$/.test(v)) return "Tribunal superior";
  return v || null;
}

/** Presentation only: do not alter the constituent records or add permissions. */
export function groupProcessList<T extends {
  id: string; title: string; number: string | null; groupId?: string | null;
  groupTitle?: string | null; stepCount: number; lastStepAt: string | null;
}>(items: T[]) {
  const seen = new Set<string>();
  return items.flatMap(item => {
    if (!item.groupId) return [{ ...item, groupedRecords: [] as T[] }];
    if (seen.has(item.groupId)) return [];
    seen.add(item.groupId);
    const members = items.filter(p => p.groupId === item.groupId);
    return [{
      ...item, title: item.groupTitle || item.title, groupedRecords: members,
      stepCount: members.reduce((sum, p) => sum + p.stepCount, 0),
      lastStepAt: members.map(p => p.lastStepAt).filter((v): v is string => !!v).sort().at(-1) ?? null,
    }];
  });
}

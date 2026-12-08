import { z } from "zod";

export type FormRowSubmission<T> = {
  submitted: boolean;
  rows: T[];
};

export type ProcessPartyFormRow = {
  id?: string;
  pole: string;
  name: string;
  proceduralRole: string | null;
  originalIdentification: string | null;
  document: string | null;
  address: string | null;
  email: string | null;
  sortOrder: number;
};

export type ExistingProcessParty = ProcessPartyFormRow & { id: string };

export type RowMutationPlan<T> = {
  updates: { id: string; data: T }[];
  creates: T[];
  deletes: string[];
};

const partySchema = z.object({
  id: z.string().trim().min(1).max(100).optional(),
  pole: z.string().trim().min(1).max(64),
  name: z.string().trim().max(300),
  proceduralRole: z.string().trim().max(255).optional().default(""),
  originalIdentification: z.string().trim().max(255).optional().default(""),
  document: z.string().trim().max(80).optional().default(""),
  address: z.string().trim().max(2000).optional().default(""),
  email: z.string().trim().max(320).optional().default(""),
});

export type ProcessSubjectFormRow = {
  id?: string;
  code: string | null;
  description: string;
  sortOrder: number;
};

export type ProcessPriorityFormRow = {
  id?: string;
  code: string | null;
  label: string;
  sortOrder: number;
};

const subjectSchema = z.object({
  id: z.string().trim().min(1).max(100).optional(),
  code: z.string().trim().max(120).optional().default(""),
  description: z.string().trim().max(500).optional().default(""),
});

const prioritySchema = z.object({
  id: z.string().trim().min(1).max(100).optional(),
  code: z.string().trim().max(120).optional().default(""),
  label: z.string().trim().max(500).optional().default(""),
});

function parseJsonArray(raw: FormDataEntryValue | null, label: string): unknown[] {
  const text = String(raw ?? "").trim();
  if (!text) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Formato inválido em ${label}.`);
  }
  if (!Array.isArray(parsed) || parsed.length > 300) {
    throw new Error(`Formato inválido em ${label}.`);
  }
  return parsed;
}

export function parseProcessPartySubmission(
  formData: FormData,
  existingParties: readonly ExistingProcessParty[] = [],
): FormRowSubmission<ProcessPartyFormRow> {
  const key = "partiesJson";
  if (!formData.has(key)) return { submitted: false, rows: [] };

  const existingById = new Map(existingParties.map((party) => [party.id, party]));
  const rows = parseJsonArray(formData.get(key), "participantes").flatMap((value, index) => {
    const parsed = partySchema.safeParse(value);
    if (!parsed.success) {
      throw new Error(`Participante #${index + 1}: ${parsed.error.issues[0]?.message ?? "dados inválidos"}`);
    }
    const row = parsed.data;
    const original = row.id ? existingById.get(row.id) : undefined;
    const knownPole = ["ACTIVE", "PASSIVE", "THIRD_PARTY", "OTHER"].includes(row.pole);
    if (!knownPole && (!original || original.pole !== row.pole)) {
      throw new Error(`Participante #${index + 1}: tipo inválido.`);
    }
    if (!row.name) {
      if (row.id) throw new Error(`Participante #${index + 1}: informe o nome ou remova a parte.`);
      return [];
    }
    if (row.email && row.email !== (original?.email ?? "") &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
      throw new Error(`Participante #${index + 1}: e-mail inválido.`);
    }
    return [{
      id: row.id,
      pole: row.pole,
      name: row.name,
      proceduralRole: row.proceduralRole || null,
      originalIdentification: row.originalIdentification || null,
      document: row.document || null,
      address: row.address || null,
      email: row.email || null,
      sortOrder: index,
    }];
  });

  return { submitted: true, rows };
}

export function parseProcessSubjectsSubmission(
  formData: FormData,
): FormRowSubmission<ProcessSubjectFormRow> {
  return parseRepeatedRows(formData, "subjectsJson", "assuntos", subjectSchema, "description");
}

export function parseProcessPrioritiesSubmission(
  formData: FormData,
): FormRowSubmission<ProcessPriorityFormRow> {
  return parseRepeatedRows(formData, "prioritiesJson", "prioridades", prioritySchema, "label");
}

function parseRepeatedRows<T extends { id?: string }>(
  formData: FormData,
  key: string,
  label: string,
  schema: z.ZodType<{ id?: string; code?: string; description?: string; label?: string }>,
  valueKey: "description" | "label",
): FormRowSubmission<T> {
  if (!formData.has(key)) return { submitted: false, rows: [] };
  const rows = parseJsonArray(formData.get(key), label).flatMap((value, index) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      throw new Error(`${label} #${index + 1}: ${parsed.error.issues[0]?.message ?? "dados inválidos"}`);
    }
    const row = parsed.data;
    const text = row[valueKey]?.trim() ?? "";
    if (!text) {
      if (row.id || row.code) throw new Error(`${label} #${index + 1}: informe a descrição.`);
      return [];
    }
    return [{
      id: row.id,
      code: row.code?.trim() || null,
      [valueKey]: text,
      sortOrder: index,
    } as unknown as T];
  });
  return { submitted: true, rows };
}

export function buildRowMutationPlan<T extends { id?: string }>(
  existingRows: readonly { id: string }[],
  submission: FormRowSubmission<T>,
): RowMutationPlan<Omit<T, "id">> {
  if (!submission.submitted) return { updates: [], creates: [], deletes: [] };

  const existingIds = new Set(existingRows.map((row) => row.id));
  const seenIds = new Set<string>();
  const updates: { id: string; data: Omit<T, "id"> }[] = [];
  const creates: Omit<T, "id">[] = [];
  for (const row of submission.rows) {
    const { id, ...data } = row;
    if (id) {
      if (!existingIds.has(id)) throw new Error("Um item informado não pertence a este processo.");
      if (seenIds.has(id)) throw new Error("Um item foi enviado mais de uma vez.");
      seenIds.add(id);
      updates.push({ id, data: data as Omit<T, "id"> });
    } else {
      creates.push(data as Omit<T, "id">);
    }
  }
  return {
    updates,
    creates,
    deletes: [...existingIds].filter((id) => !seenIds.has(id)),
  };
}

export function parseBoundedTextField(
  formData: FormData,
  key: string,
  label: string,
  maximumLength: number,
  existingValue: string | null = null,
): string | null {
  if (!formData.has(key)) return existingValue;
  const value = String(formData.get(key) ?? "").trim();
  if (value.length > maximumLength) throw new Error(`${label} excede o limite de ${maximumLength} caracteres.`);
  return value || null;
}

export function parseOptionalDateField(
  formData: FormData,
  key: string,
  label: string,
  existingValue: Date | null = null,
): Date | null {
  if (!formData.has(key)) return existingValue;
  const value = String(formData.get(key) ?? "").trim();
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${label} inválida.`);
  const date = new Date(`${value}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`${label} inválida.`);
  }
  return date;
}

export function parseNullableBooleanField(
  formData: FormData,
  key: string,
  label: string,
  existingValue: boolean | null = null,
): boolean | null {
  if (!formData.has(key)) return existingValue;
  const value = String(formData.get(key) ?? "").trim();
  if (value === "") return null;
  if (value === "true") return true;
  if (value === "false") return false;
  throw new Error(`${label}: escolha Não informado, Sim ou Não.`);
}

export function parseOptionalIntegerField(
  formData: FormData,
  key: string,
  label: string,
  existingValue: number | null = null,
): number | null {
  if (!formData.has(key)) return existingValue;
  const value = String(formData.get(key) ?? "").trim();
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 2_147_483_647) {
    throw new Error(`${label} deve ser um número inteiro não negativo.`);
  }
  return parsed;
}

export function assertProcessManagementAccess(
  role: string,
  sessionCompanyId: string | null,
  processCompanyId: string,
): void {
  if (!["ADMIN", "MANAGER", "USER"].includes(role)) throw new Error("Sem permissão");
  if (role !== "ADMIN" && sessionCompanyId !== processCompanyId) {
    throw new Error("Sem permissão para este escritório");
  }
}

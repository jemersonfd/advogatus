import { parseProcessMoney } from "./process-money";
import { normalizeCsvHeader, parseSemicolonCsv } from "./process-import";

export const COURT_EXPORT_COLUMNS = [
  "numero_processo",
  "titulo",
  "vara",
  "jurisdicao",
  "distribuido_em",
  "ultimo_movimento",
  "status",
  "movimentacoes",
  "classe_judicial",
  "assuntos",
  "autuacao",
  "ultima_distribuicao",
  "valor_da_causa",
  "segredo_justica",
  "juizo_100_digital",
  "justica_gratuita",
  "tutela_liminar",
  "prioridade",
  "orgao_julgador",
  "cargo_judicial",
  "competencia",
  "polo_ativo",
  "polo_passivo",
  "advogados_polo_ativo",
  "advogados_polo_passivo",
  "outros_participantes",
  "dados_adicionais",
  "dados_complementares_coletados",
] as const;

export type CourtLocalDateTime = string;
export type CourtPartyPole = "ACTIVE" | "PASSIVE" | "OTHER";

export type CourtCsvIssue = {
  rowNumber: number;
  field: string;
  code: string;
};

export type CourtCsvMovement = {
  occurredAt: CourtLocalDateTime | null;
  originalTimestamp: string | null;
  title: string | null;
};

export type CourtCsvSubject = {
  code: string | null;
  description: string;
  originalValue: string;
  sortOrder: number;
};

export type CourtCsvPriority = {
  code: string | null;
  label: string;
  originalValue: string;
  sortOrder: number;
};

export type CourtCsvParty = {
  index: number;
  pole: CourtPartyPole;
  proceduralRole: string | null;
  originalIdentification: string;
  name: string | null;
  document: string | null;
  address: string | null;
  email: string | null;
  sourceGroup: string;
};

export type CourtCsvRepresentation = {
  partyIndex: number | null;
  partyOriginalIdentification: string | null;
  unresolvedPartyReference: string | null;
  sources: string[];
};

export type CourtCsvExternalLawyer = {
  index: number;
  name: string | null;
  oabNumber: string | null;
  oabState: string | null;
  document: string | null;
  email: string | null;
  originalIdentification: string;
  originalIdentifications: string[];
  representations: CourtCsvRepresentation[];
};

export type CourtCsvHearing = {
  startsAtLocal: CourtLocalDateTime | null;
  description: string;
  originalValue: string;
};

/**
 * Parser-only shape. Dates deliberately have no timezone suffix: values from
 * these court exports are wall-clock times in BRT, not UTC instants. `status`
 * is intentionally absent; the CSV status column maps to `lastMovementText`.
 */
export type CourtCsvProcess = {
  rowNumber: number;
  number: string | null;
  title: string | null;
  vara: string | null;
  jurisdiction: string | null;
  tribunal: string | null;
  courtInstance: string | null;
  caseClassCode: string | null;
  caseClassDescription: string | null;
  caseClassAbbreviation: string | null;
  distributedAt: CourtLocalDateTime | null;
  lastDistributionAt: CourtLocalDateTime | null;
  autuationAt: CourtLocalDateTime | null;
  filingDate: CourtLocalDateTime | null;
  lastMovementAt: CourtLocalDateTime | null;
  lastMovementText: string | null;
  caseValue: string | null;
  secretJustice: boolean | null;
  digitalCourt: boolean | null;
  legalAidRequested: boolean | null;
  legalAidGranted: boolean | null;
  tutelaLiminar: boolean | null;
  judicialBody: string | null;
  judicialPosition: string | null;
  competence: string | null;
  rapporteur: string | null;
  collegiateBody: string | null;
  referenceProcessNumber: string | null;
  movements: CourtCsvMovement[];
  subjects: CourtCsvSubject[];
  priorities: CourtCsvPriority[];
  parties: CourtCsvParty[];
  externalLawyers: CourtCsvExternalLawyer[];
  hearings: CourtCsvHearing[];
};

export type ParsedCourtCsv = {
  records: CourtCsvProcess[];
  issues: CourtCsvIssue[];
};

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asText(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  return null;
}

function normalizeKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9]+/g, "");
}

function getRecordValue(record: UnknownRecord, aliases: readonly string[]): unknown {
  const normalizedAliases = new Set(aliases.map(normalizeKey));
  for (const [key, value] of Object.entries(record)) {
    if (normalizedAliases.has(normalizeKey(key))) return value;
  }
  return undefined;
}

function getText(record: UnknownRecord, aliases: readonly string[]): string | null {
  return asText(getRecordValue(record, aliases));
}

function parseJsonCell(
  raw: string,
  rowNumber: number,
  field: string,
  issues: CourtCsvIssue[],
): unknown {
  if (!raw.trim()) return null;
  try {
    return JSON.parse(raw);
  } catch {
    issues.push({ rowNumber, field, code: "invalid_json" });
    return null;
  }
}

function reportIssue(
  issues: CourtCsvIssue[],
  rowNumber: number,
  field: string,
  code: string,
) {
  issues.push({ rowNumber, field, code });
}

/**
 * Parses date-only and local date-time values without applying a timezone
 * conversion. Both Brazilian dd/MM/yyyy and ISO yyyy-MM-dd forms are accepted.
 */
export function parseCourtLocalDateTime(raw: string | null | undefined): CourtLocalDateTime | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;

  const br = /^(\d{2})\/(\d{2})\/(\d{4})(?:[ T]+(\d{2}):(\d{2})(?::(\d{2})(\.\d+)?)?)?$/.exec(value);
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d+)?)?)?$/.exec(value);
  if (!br && !iso) throw new Error("invalid_date");

  const year = Number(br ? br[3] : iso![1]);
  const month = Number(br ? br[2] : iso![2]);
  const day = Number(br ? br[1] : iso![3]);
  const hour = Number((br ?? iso)![4] ?? "0");
  const minute = Number((br ?? iso)![5] ?? "0");
  const second = Number((br ?? iso)![6] ?? "0");
  const fraction = (br ?? iso)![7] ?? "";

  if (
    month < 1 || month > 12 || day < 1 || day > 31 ||
    hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59
  ) {
    throw new Error("invalid_date");
  }
  const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error("invalid_date");
  }

  const date = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (!br?.[4] && !iso?.[4]) return date;
  return `${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}${fraction}`;
}

function parseDateCell(
  raw: string,
  rowNumber: number,
  field: string,
  issues: CourtCsvIssue[],
): CourtLocalDateTime | null {
  if (!raw.trim()) return null;
  try {
    return parseCourtLocalDateTime(raw);
  } catch {
    reportIssue(issues, rowNumber, field, "invalid_local_datetime");
    return null;
  }
}

function parseNullableBoolean(raw: string | null | undefined): boolean | null {
  const value = normalizeKey(String(raw ?? ""));
  if (!value || ["naoinformado", "desconhecido", "null", "n/a"].includes(value)) return null;
  if (["sim", "s", "true", "verdadeiro", "yes", "y", "1", "ha", "possui"].includes(value)) return true;
  if (["nao", "n", "false", "falso", "no", "0", "naoha", "naopossui"].includes(value)) return false;
  return null;
}

function parseBooleanCell(
  raw: string,
  rowNumber: number,
  field: string,
  issues: CourtCsvIssue[],
): boolean | null {
  if (!raw.trim()) return null;
  const result = parseNullableBoolean(raw);
  if (result === null && !["naoinformado", "desconhecido", "n/a"].includes(normalizeKey(raw))) {
    reportIssue(issues, rowNumber, field, "unknown_boolean");
  }
  return result;
}

function parseCodeAndDescription(value: unknown): { code: string | null; description: string | null } {
  if (isRecord(value)) {
    const code = getText(value, ["codigo", "código", "code", "cod"]);
    const description = getText(value, ["descricao", "descrição", "description", "assunto", "nome", "label", "titulo", "título"]);
    return { code, description };
  }
  const text = asText(value);
  if (!text) return { code: null, description: null };
  const match = /^\s*(\d+(?:[./-][A-Za-z0-9]+)*)\s*[-–—:]\s*(.+?)\s*$/.exec(text);
  return match
    ? { code: match[1], description: match[2] }
    : { code: null, description: text };
}

function parseSubjectList(
  value: unknown,
  rowNumber: number,
  issues: CourtCsvIssue[],
): CourtCsvSubject[] {
  if (value === null || value === undefined) return [];
  if (!Array.isArray(value)) {
    reportIssue(issues, rowNumber, "assuntos", "expected_json_array");
    return [];
  }
  const subjects: CourtCsvSubject[] = [];
  for (const [index, item] of value.entries()) {
    const parsed = parseCodeAndDescription(item);
    if (!parsed.description) {
      reportIssue(issues, rowNumber, "assuntos", "subject_without_description");
      continue;
    }
    subjects.push({
      code: parsed.code,
      description: parsed.description,
      originalValue: typeof item === "string" ? item : JSON.stringify(item),
      sortOrder: index,
    });
  }
  return subjects;
}

function parsePriorityList(
  raw: string,
  rowNumber: number,
  issues: CourtCsvIssue[],
): CourtCsvPriority[] {
  if (!raw.trim()) return [];
  let source: unknown = raw;
  if (/^\s*[\[{]/.test(raw)) {
    source = parseJsonCell(raw, rowNumber, "prioridade", issues);
  }
  const values = Array.isArray(source)
    ? source
    : typeof source === "string"
      ? splitPrioritiesOutsideParentheses(source)
      : source === null
        ? []
        : [source];

  const priorities: CourtCsvPriority[] = [];
  for (const [index, item] of values.entries()) {
    const parsed = parseCodeAndDescription(item);
    if (!parsed.description) {
      reportIssue(issues, rowNumber, "prioridade", "priority_without_label");
      continue;
    }
    if (normalizeKey(parsed.description) === "nao") continue;
    priorities.push({
      code: parsed.code,
      label: parsed.description,
      originalValue: typeof item === "string" ? item : JSON.stringify(item),
      sortOrder: index,
    });
  }
  return priorities;
}

function splitPrioritiesOutsideParentheses(value: string): string[] {
  const result: string[] = [];
  let current = "";
  let depth = 0;
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (character === "(") depth += 1;
    else if (character === ")" && depth > 0) depth -= 1;

    if (depth === 0 && (character === "," || character === "\n" || character === "\r")) {
      const trimmed = current.trim();
      if (trimmed) result.push(trimmed);
      current = "";
      if (character === "\r" && value[index + 1] === "\n") index += 1;
      continue;
    }
    current += character;
  }
  const trimmed = current.trim();
  if (trimmed) result.push(trimmed);
  return result;
}

function parseIdentityObject(value: unknown): UnknownRecord | null {
  if (isRecord(value)) return value;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function labeledValue(text: string, labels: readonly string[]): string | null {
  const labelPattern = labels.map(escapeRegExp).join("|");
  const expression = new RegExp(
    `(?:^|[\\r\\n;|,(])\\s*(?:${labelPattern})\\s*(?:[:=]|\\s-\\s)\\s*([^\\r\\n;|,)]+)`,
    "i",
  );
  return expression.exec(text)?.[1]?.trim() || null;
}

function parseDocument(text: string, source: UnknownRecord | null): string | null {
  const direct = source && getText(source, ["documento", "document", "cpf", "cnpj", "doc"]);
  if (direct) {
    const digits = direct.replace(/\D/g, "");
    return digits || direct;
  }
  const labeled = labeledValue(text, ["CPF", "CNPJ", "Documento", "Document", "Doc."]);
  const value = labeled ?? text.match(/\b(?:\d{3}\.?\d{3}\.?\d{3}-?\d{2}|\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})\b/)?.[0] ?? null;
  return value?.replace(/\D/g, "") || null;
}

function parseOab(text: string, source: UnknownRecord | null): { number: string | null; state: string | null } {
  const directOab = source && getText(source, ["oab", "registro oab", "oab_number"]);
  const directState = source && getText(source, ["oabState", "uf oab", "estado oab"]);
  const value = directOab ?? text;
  const withStateFirst = /\bOAB\b\s*(?:[:#-]\s*)?(?:\/\s*)?([A-Z]{2})\s*(?:[:#-]\s*)?(\d[\dA-Z./-]*)/i.exec(value);
  const numberFirst = /\bOAB\b\s*(?:(?:\/|[:#-])\s*)?(?:N(?:[º°.]|º)?\s*)?(\d[\dA-Z./-]*)(?:\s*\/\s*([A-Z]{2}))?/i.exec(value);
  const match = withStateFirst
    ? { state: withStateFirst[1], number: withStateFirst[2] }
    : numberFirst
      ? { state: numberFirst[2], number: numberFirst[1] }
      : null;
  if (!match) return { number: null, state: directState?.toUpperCase() ?? null };

  let number = match.number.replace(/[.,;:]+$/, "");
  let state = match.state?.toUpperCase() ?? directState?.toUpperCase() ?? null;
  const suffix = /^(.+?)\/([A-Z]{2})$/i.exec(number);
  if (suffix) {
    number = suffix[1];
    state ??= suffix[2].toUpperCase();
  }
  return { number: number || null, state };
}

function parseEmail(text: string, source: UnknownRecord | null): string | null {
  const direct = source && getText(source, ["email", "e-mail", "correio eletronico"]);
  if (direct) return direct;
  return text.match(/[^\s<>()[\],;]+@[^\s<>()[\],;]+\.[^\s<>()[\],;]+/u)?.[0]?.replace(/[.,;:]+$/, "") ?? null;
}

function parseAddress(text: string, source: UnknownRecord | null): string | null {
  const direct = source && getText(source, ["endereco", "endereço", "address", "logradouro"]);
  if (direct) return direct;

  const lines = text.split(/\r?\n/);
  const result: string[] = [];
  let capturing = false;
  const stopLabel = /^\s*(?:CPF|CNPJ|OAB|E-?mail|Email|Papel|Tipo|Qualifica[cç][aã]o|Telefone)\s*[:=]/i;
  const startLabel = /^\s*(?:Endere[cç]o|Address|Domic[ií]lio|Logradouro)\s*[:=]\s*(.*)$/i;
  const addressLine = /^\s*(?:Rua\b|R\.\s|Avenida\b|Av\.\s|Travessa\b|Alameda\b|Pra[cç]a\b|Rodovia\b|Estrada\b|Bairro\s*[:=]|CEP\s*[:=])/i;
  for (const line of lines) {
    const start = startLabel.exec(line);
    if (start) {
      capturing = true;
      if (start[1].trim()) result.push(start[1].trim());
      continue;
    }
    if (stopLabel.test(line)) {
      capturing = false;
      continue;
    }
    if (capturing || addressLine.test(line)) {
      if (line.trim()) result.push(line.trim());
      capturing = true;
    } else if (result.length) {
      capturing = false;
    }
  }
  return result.length ? result.join("\n") : null;
}

function parseRole(text: string, source: UnknownRecord | null): string | null {
  const direct = source && getText(source, ["papel", "role", "tipo", "qualificacao", "qualificação", "funcao", "função"]);
  if (direct) return direct;
  return labeledValue(text, ["Papel", "Role", "Tipo", "Qualificação", "Qualificacao", "Função", "Funcao"]);
}

function stripIdentificationDetails(text: string): string {
  return text
    .replace(/\([^)]*(?:CPF|CNPJ|OAB|E-?mail|Email|Endere[cç]o|Address)[^)]*\)/gi, " ")
    .replace(/\b(?:CPF|CNPJ|Documento|Document|Doc\.?)\s*(?:[:=]|-\s*)\s*[\d./-]+/gi, " ")
    .replace(/\bOAB\s*(?:\/\s*[A-Z]{2})?\s*(?:N(?:[º°.]|º)?\s*)?[:#-]?\s*\d[\dA-Z./-]*/gi, " ")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, " ")
    .replace(/^\s*(?:Endere[cç]o|Address|Domic[ií]lio|Logradouro)\s*[:=][^\r\n]*/gim, " ")
    .trim();
}

function stripProceduralRoleSuffix(value: string): string {
  const roleLabel =
    "(?:ADVOGAD[OA](?:\\s*\\(A\\))?|PATRONO(?:A)?|PROCURADOR(?:A)?|REPRESENTANTE(?:\\s+LEGAL)?|DEFENSOR(?:A)?)";
  return value
    .replace(new RegExp(`\\s*(?:\\(\\s*${roleLabel}\\s*\\)|[,;|–—-]\\s*${roleLabel}|\\s+${roleLabel})\\s*$`, "iu"), "")
    .trim();
}

function parseName(text: string, source: UnknownRecord | null): string | null {
  const direct = source && getText(source, ["nome", "name", "razao social", "razão social", "parte"]);
  if (direct) return stripProceduralRoleSuffix(direct);
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const nameLine = lines.find((line) => /^(?:Nome|Name|Advogado(?:a)?|Representante|Parte)\s*[:=]/i.test(line));
  const candidate = nameLine ?? lines.find((line) => !/^(?:CPF|CNPJ|OAB|E-?mail|Email|Endere[cç]o|Address|Papel|Tipo)\s*[:=]/i.test(line));
  if (!candidate) return null;
  const extracted = candidate.replace(/^(?:Nome|Name|Advogado(?:a)?|Representante|Parte)\s*[:=]\s*/i, "");
  const cleaned = stripIdentificationDetails(extracted)
    .replace(/\s*(?:[,;|–—-]\s*)?(?:CPF|CNPJ|OAB|E-?mail|Email)\b.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return stripProceduralRoleSuffix(cleaned) || null;
}

type ParsedIdentity = {
  original: string;
  name: string | null;
  document: string | null;
  address: string | null;
  email: string | null;
  oabNumber: string | null;
  oabState: string | null;
  role: string | null;
};

function parseIdentity(value: unknown): ParsedIdentity {
  const original = typeof value === "string" ? value : value == null ? "" : JSON.stringify(value);
  const source = parseIdentityObject(value);
  const text = source ? Object.entries(source).map(([key, item]) => `${key}: ${asText(item) ?? ""}`).join("\n") : original;
  const oab = parseOab(text, source);
  return {
    original,
    name: parseName(text, source),
    document: parseDocument(text, source),
    address: parseAddress(text, source),
    email: parseEmail(text, source),
    oabNumber: oab.number,
    oabState: oab.state,
    role: parseRole(text, source),
  };
}

function parseList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function getIdentification(value: unknown): unknown {
  if (isRecord(value)) return getRecordValue(value, ["identificacao", "identificação", "name", "nome"]);
  return value;
}

function normalizeIdentityKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function parsePartyEntries(
  value: unknown,
  pole: CourtPartyPole,
  sourceGroup: string,
  fallbackRole: string | null,
  parties: CourtCsvParty[],
  externalLawyers: CourtCsvExternalLawyer[],
  rowNumber: number,
  issues: CourtCsvIssue[],
) {
  for (const entry of parseList(value)) {
    const identityValue = getIdentification(entry);
    if (identityValue === null || identityValue === undefined || identityValue === "") {
      reportIssue(issues, rowNumber, sourceGroup, "participant_without_identification");
      continue;
    }

    const parsed = parseIdentity(identityValue);
    const partyIndex = parties.length;
    const party: CourtCsvParty = {
      index: partyIndex,
      pole,
      proceduralRole: parsed.role ?? fallbackRole,
      originalIdentification: parsed.original,
      name: parsed.name,
      document: parsed.document,
      address: parsed.address,
      email: parsed.email,
      sourceGroup,
    };
    parties.push(party);

    const representatives = isRecord(entry)
      ? getRecordValue(entry, ["representantes", "representatives", "advogados"])
      : null;
    for (const representative of parseList(representatives)) {
      addExternalLawyer(externalLawyers, representative, {
        partyIndex,
        partyOriginalIdentification: party.originalIdentification,
        unresolvedPartyReference: null,
        sources: [`${sourceGroup}.representantes`],
      });
    }
  }
}

function addExternalLawyer(
  lawyers: CourtCsvExternalLawyer[],
  identification: unknown,
  representation: CourtCsvRepresentation,
) {
  const identificationValue = getIdentification(identification);
  if (identificationValue === null || identificationValue === undefined || identificationValue === "") return;
  const parsed = parseIdentity(identificationValue);
  const key = parsed.oabNumber
    ? `oab:${normalizeIdentityKey(`${parsed.oabState ?? ""} ${parsed.oabNumber}`)}`
    : parsed.document
      ? `doc:${parsed.document}`
      : `raw:${normalizeIdentityKey(parsed.original)}`;
  let lawyer = lawyers.find((item) => {
    const existingKey = item.oabNumber
      ? `oab:${normalizeIdentityKey(`${item.oabState ?? ""} ${item.oabNumber}`)}`
      : item.document
        ? `doc:${item.document}`
        : `raw:${normalizeIdentityKey(item.originalIdentification)}`;
    const conflictingName = item.name && parsed.name &&
      normalizeIdentityKey(item.name) !== normalizeIdentityKey(parsed.name);
    const conflictingDocument = item.document && parsed.document && item.document !== parsed.document;
    const conflictingOab = item.oabNumber && parsed.oabNumber &&
      (normalizeIdentityKey(item.oabNumber) !== normalizeIdentityKey(parsed.oabNumber) ||
        (item.oabState && parsed.oabState && item.oabState !== parsed.oabState));
    return existingKey === key && !conflictingName && !conflictingDocument && !conflictingOab;
  });
  if (!lawyer) {
    lawyer = {
      index: lawyers.length,
      name: parsed.name,
      oabNumber: parsed.oabNumber,
      oabState: parsed.oabState,
      document: parsed.document,
      email: parsed.email,
      originalIdentification: parsed.original,
      originalIdentifications: parsed.original ? [parsed.original] : [],
      representations: [],
    };
    lawyers.push(lawyer);
  } else {
    if (!lawyer.name) lawyer.name = parsed.name;
    if (!lawyer.oabNumber) lawyer.oabNumber = parsed.oabNumber;
    if (!lawyer.oabState) lawyer.oabState = parsed.oabState;
    if (!lawyer.document) lawyer.document = parsed.document;
    if (!lawyer.email) lawyer.email = parsed.email;
    if (parsed.original && !lawyer.originalIdentifications.includes(parsed.original)) {
      lawyer.originalIdentifications.push(parsed.original);
    }
  }

  const existing = lawyer.representations.find((item) =>
    item.partyIndex === representation.partyIndex &&
    normalizeIdentityKey(item.unresolvedPartyReference ?? "") ===
      normalizeIdentityKey(representation.unresolvedPartyReference ?? ""),
  );
  if (existing) {
    existing.sources = [...new Set([...existing.sources, ...representation.sources])];
  } else {
    lawyer.representations.push(representation);
  }
}

function resolvePartyReference(
  rawReference: unknown,
  preferredPole: CourtPartyPole,
  parties: CourtCsvParty[],
): { partyIndex: number | null; partyOriginalIdentification: string | null; unresolved: string | null } {
  const reference = asText(rawReference);
  if (!reference) return { partyIndex: null, partyOriginalIdentification: null, unresolved: null };
  const parsedReference = parseIdentity(reference);
  const preferred = parties.filter((party) => party.pole === preferredPole);
  const candidates = [...preferred, ...parties.filter((party) => party.pole !== preferredPole)];

  // Strong identifiers take priority; a name cannot override a conflicting
  // document. Never choose the first of several equally matching parties.
  const matches = parsedReference.document
    ? candidates.filter((item) => item.document === parsedReference.document)
    : candidates.filter((item) =>
        normalizeIdentityKey(item.originalIdentification) === normalizeIdentityKey(reference) ||
        Boolean(parsedReference.name && item.name && normalizeIdentityKey(parsedReference.name) === normalizeIdentityKey(item.name)),
      );
  const preferredMatches = matches.filter((item) => item.pole === preferredPole);
  const scopedMatches = preferredMatches.length > 0 ? preferredMatches : matches;
  const party = scopedMatches.length === 1 ? scopedMatches[0] : null;
  return party
    ? { partyIndex: party.index, partyOriginalIdentification: party.originalIdentification, unresolved: null }
    : { partyIndex: null, partyOriginalIdentification: null, unresolved: reference };
}

function readAdditionalField(additional: UnknownRecord | null, aliases: readonly string[]): string | null {
  return additional ? getText(additional, aliases) : null;
}

function readDisplayedField(
  additional: UnknownRecord | null,
  aliases: readonly string[],
  valueKeys: readonly string[] = ["value"],
): string | null {
  if (!additional) return null;
  const displayed = getRecordValue(additional, ["campos_exibidos", "displayed_fields"]);
  if (!Array.isArray(displayed)) return null;
  const normalizedAliases = new Set(aliases.map(normalizeKey));
  for (const item of displayed) {
    if (!isRecord(item)) continue;
    const label = asText(getRecordValue(item, ["label"]));
    if (label && normalizedAliases.has(normalizeKey(label))) {
      for (const key of valueKeys) {
        const value = asText(getRecordValue(item, [key]));
        if (value !== null) return value;
      }
    }
  }
  return null;
}

function parseHearings(additional: UnknownRecord | null, rowNumber: number, issues: CourtCsvIssue[]): CourtCsvHearing[] {
  const source = readDisplayedField(additional, ["Data das audiências", "Data das audiencias"]);
  if (!source) return [];
  const pattern = /Dia\s+(\d{2}\/\d{2}\/\d{4})\s+às\s+(\d{2}:\d{2})(?:\s*-\s*([\s\S]*?))(?=(?:\r?\n\s*)?Dia\s+\d{2}\/\d{2}\/\d{4}\s+às\s+\d{2}:\d{2}|$)/gim;
  const hearings: CourtCsvHearing[] = [];
  for (const match of source.matchAll(pattern)) {
    let startsAtLocal: CourtLocalDateTime | null = null;
    try {
      startsAtLocal = parseCourtLocalDateTime(`${match[1]} ${match[2]}`);
    } catch {
      reportIssue(issues, rowNumber, "dados_adicionais.campos_exibidos", "invalid_hearing_datetime");
    }
    hearings.push({
      startsAtLocal,
      description: (match[3] ?? "").replace(/^\s+|\s+$/g, ""),
      originalValue: match[0].replace(/^\s+|\s+$/g, ""),
    });
  }
  if (hearings.length === 0) {
    reportIssue(issues, rowNumber, "dados_adicionais.campos_exibidos", "hearing_value_unparsed");
    hearings.push({
      startsAtLocal: null,
      description: source.trim(),
      originalValue: source.trim(),
    });
  }
  return hearings;
}

function parseMovements(
  value: unknown,
  rowNumber: number,
  issues: CourtCsvIssue[],
): CourtCsvMovement[] {
  if (value === null || value === undefined) return [];
  if (!Array.isArray(value)) {
    reportIssue(issues, rowNumber, "movimentacoes", "expected_json_array");
    return [];
  }
  const movements: CourtCsvMovement[] = [];
  for (const item of value) {
    const record = isRecord(item) ? item : null;
    const rawTimestamp = record
      ? asText(getRecordValue(record, ["timestamp", "data", "data_hora", "datahora", "occurredAt"]))
      : null;
    let occurredAt: CourtLocalDateTime | null = null;
    if (rawTimestamp) {
      try {
        occurredAt = parseCourtLocalDateTime(rawTimestamp);
      } catch {
        reportIssue(issues, rowNumber, "movimentacoes.timestamp", "invalid_local_datetime");
      }
    }
    const title = record
      ? asText(getRecordValue(record, ["titulo", "title", "descricao", "descrição", "nome"]))
      : asText(item);
    if (!title) reportIssue(issues, rowNumber, "movimentacoes.titulo", "movement_without_title");
    movements.push({ occurredAt, originalTimestamp: rawTimestamp, title });
  }
  return movements;
}

function parseMoneyCell(raw: string, rowNumber: number, issues: CourtCsvIssue[]): string | null {
  if (!raw.trim()) return null;
  try {
    return parseProcessMoney(raw);
  } catch {
    reportIssue(issues, rowNumber, "valor_da_causa", "invalid_decimal");
    return null;
  }
}

function mapRecord(
  fields: string[],
  columnIndexes: Map<string, number>,
  rowNumber: number,
  issues: CourtCsvIssue[],
): CourtCsvProcess {
  const value = (column: string) => fields[columnIndexes.get(column) ?? -1]?.trim() ?? "";
  const additionalValue = parseJsonCell(value("dados_adicionais"), rowNumber, "dados_adicionais", issues);
  const additional = isRecord(additionalValue) ? additionalValue : null;

  const parties: CourtCsvParty[] = [];
  const externalLawyers: CourtCsvExternalLawyer[] = [];
  parsePartyEntries(
    parseJsonCell(value("polo_ativo"), rowNumber, "polo_ativo", issues),
    "ACTIVE",
    "polo_ativo",
    null,
    parties,
    externalLawyers,
    rowNumber,
    issues,
  );
  parsePartyEntries(
    parseJsonCell(value("polo_passivo"), rowNumber, "polo_passivo", issues),
    "PASSIVE",
    "polo_passivo",
    null,
    parties,
    externalLawyers,
    rowNumber,
    issues,
  );

  const otherParticipantsValue = parseJsonCell(value("outros_participantes"), rowNumber, "outros_participantes", issues);
  if (isRecord(otherParticipantsValue)) {
    for (const [groupName, groupValue] of Object.entries(otherParticipantsValue)) {
      parsePartyEntries(
        groupValue,
        "OTHER",
        "outros_participantes",
        groupName,
        parties,
        externalLawyers,
        rowNumber,
        issues,
      );
    }
  } else if (otherParticipantsValue !== null) {
    reportIssue(issues, rowNumber, "outros_participantes", "expected_grouped_object");
  }

  for (const [field, pole] of [
    ["advogados_polo_ativo", "ACTIVE"],
    ["advogados_polo_passivo", "PASSIVE"],
  ] as const) {
    const lawyers = parseJsonCell(value(field), rowNumber, field, issues);
    for (const item of parseList(lawyers)) {
      const identity = isRecord(item)
        ? getRecordValue(item, ["identificacao", "identificação", "name", "nome"])
        : item;
      const representedRaw = isRecord(item)
        ? getRecordValue(item, ["parte_representada", "parte representada", "represented_party"])
        : null;
      const resolved = resolvePartyReference(representedRaw, pole, parties);
      addExternalLawyer(externalLawyers, identity, {
        partyIndex: resolved.partyIndex,
        partyOriginalIdentification: resolved.partyOriginalIdentification,
        unresolvedPartyReference: resolved.unresolved,
        sources: [field],
      });
    }
  }

  const movements = parseMovements(
    parseJsonCell(value("movimentacoes"), rowNumber, "movimentacoes", issues),
    rowNumber,
    issues,
  );
  const subjects = parseSubjectList(
    parseJsonCell(value("assuntos"), rowNumber, "assuntos", issues),
    rowNumber,
    issues,
  );
  const priorities = parsePriorityList(value("prioridade"), rowNumber, issues);
  const classValue = value("classe_judicial");
  const parsedClass = classValue ? parseCodeAndDescription(classValue) : { code: null, description: null };
  const legalAidRequest = readDisplayedField(additional, [
    "Pedido de Assistência Judiciária Gratuita",
    "Pedido de Assistência Judiciária Gratuita:",
  ], ["flag", "value"]);
  const legalAidRequested = parseNullableBoolean(legalAidRequest);
  if (legalAidRequest && legalAidRequested === null) {
    reportIssue(issues, rowNumber, "dados_adicionais.Pedido de Assistência Judiciária Gratuita", "unknown_boolean");
  }

  return {
    rowNumber,
    number: value("numero_processo") || null,
    title: value("titulo") || null,
    vara: value("vara") || null,
    jurisdiction: value("jurisdicao") || null,
    tribunal: readAdditionalField(additional, ["tribunal", "court"]),
    courtInstance: readAdditionalField(additional, ["instancia", "instância", "grau"]),
    caseClassCode: parsedClass.code,
    caseClassDescription: parsedClass.description,
    caseClassAbbreviation: null,
    distributedAt: parseDateCell(value("distribuido_em"), rowNumber, "distribuido_em", issues),
    lastDistributionAt: parseDateCell(value("ultima_distribuicao"), rowNumber, "ultima_distribuicao", issues),
    autuationAt: parseDateCell(value("autuacao"), rowNumber, "autuacao", issues),
    filingDate: null,
    lastMovementAt: parseDateCell(value("ultimo_movimento"), rowNumber, "ultimo_movimento", issues),
    // The source `status` is the description of the latest movement, never Process.status.
    lastMovementText: value("status") || null,
    caseValue: parseMoneyCell(value("valor_da_causa"), rowNumber, issues),
    secretJustice: parseBooleanCell(value("segredo_justica"), rowNumber, "segredo_justica", issues),
    digitalCourt: parseBooleanCell(value("juizo_100_digital"), rowNumber, "juizo_100_digital", issues),
    legalAidRequested,
    legalAidGranted: parseBooleanCell(value("justica_gratuita"), rowNumber, "justica_gratuita", issues),
    tutelaLiminar: parseBooleanCell(value("tutela_liminar"), rowNumber, "tutela_liminar", issues),
    judicialBody: value("orgao_julgador") || null,
    judicialPosition: value("cargo_judicial") || null,
    competence: value("competencia") || null,
    rapporteur: readAdditionalField(additional, ["relator", "rapporteur"]),
    collegiateBody: readAdditionalField(additional, ["orgao_julgador_colegiado", "órgão julgador colegiado", "collegiate body"]),
    referenceProcessNumber: readAdditionalField(additional, ["Processo referência", "processo_referencia", "reference process"]),
    movements,
    subjects,
    priorities,
    parties,
    externalLawyers,
    hearings: parseHearings(additional, rowNumber, issues),
  };
}

/**
 * Maps the 28-column TJPB/TRT court export to a parser-only domain shape.
 * It does not write to the database, merge CNJs, infer parties from title,
 * deduplicate movements, or consume collection/capture metadata.
 */
export function parseCourtExportCsv(text: string): ParsedCourtCsv {
  const rows = parseSemicolonCsv(text);
  if (rows.length === 0) throw new Error("O CSV não contém cabeçalho.");

  const headers = rows[0].map(normalizeCsvHeader);
  const columnIndexes = new Map(headers.map((header, index) => [header, index]));
  const missingColumns = COURT_EXPORT_COLUMNS.filter((column) => !columnIndexes.has(normalizeCsvHeader(column)));
  if (missingColumns.length) {
    throw new Error(`CSV judicial sem as colunas esperadas: ${missingColumns.join(", ")}.`);
  }

  const issues: CourtCsvIssue[] = [];
  const records: CourtCsvProcess[] = [];
  for (let index = 1; index < rows.length; index += 1) {
    const fields = rows[index];
    if (!fields.some((field) => field.trim())) continue;
    const rowNumber = index + 1;
    if (fields.length !== headers.length) {
      reportIssue(issues, rowNumber, "row", "column_count_mismatch");
    }
    records.push(mapRecord(fields, columnIndexes, rowNumber, issues));
  }
  return { records, issues };
}

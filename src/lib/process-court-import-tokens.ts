import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { CourtCsvIssue, CourtCsvProcess } from "./process-court-export";
import type { CourtCsvRowResolution } from "./process-court-import";
import type { CourtReconciliationContext } from "./process-court-reconciliation";
import type { CourtProcessChoice } from "./process-court-reconciliation-types";

const TOKEN_VERSION = 1;
const PREVIEW_TTL_MS = 60 * 60 * 1000;
const READY_TTL_MS = 60 * 60 * 1000;
const MAX_TOKEN_LENGTH = 2 * 1024 * 1024;

export type CourtImportGroupMember = {
  rowNumber: number;
  sourceLawyerIndexes: number[];
};

export type CourtImportPreviewClaims = {
  type: "court-import-preview";
  version: 1;
  requesterUserId: string;
  companyId: string;
  batchId: string;
  expiresAt: number;
  cutoffDate: string | null;
  rows: { rowNumber: number; digest: string; included: boolean }[];
  groups: { groupId: string; members: CourtImportGroupMember[] }[];
  issues: CourtCsvIssue[];
  reconciliation?: CourtReconciliationContext & {
    suggestions: { rowNumber: number; choice: CourtProcessChoice | null }[];
  };
};

export type CourtImportReadyClaims = {
  type: "court-import-ready";
  version: 1;
  requesterUserId: string;
  companyId: string;
  batchId: string;
  expiresAt: number;
  rows: {
    rowNumber: number;
    digest: string;
    resolution: CourtCsvRowResolution;
    issues: CourtCsvIssue[];
  }[];
  reconciliation?: CourtReconciliationContext;
};

function signingSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret) throw new Error("A chave de sessão não está configurada para validar esta prévia.");
  return secret;
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const object = value as Record<string, unknown>;
  const entries = Object.keys(object)
    .filter((key) => object[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(object[key])}`);
  return `{${entries.join(",")}}`;
}

function signEncoded(namespace: string, encodedPayload: string): string {
  return createHmac("sha256", signingSecret())
    .update(`${namespace}.${encodedPayload}`)
    .digest("base64url");
}

function sign<T extends { type: string; version: 1 }>(payload: T, namespace: string): string {
  const encoded = Buffer.from(canonicalJson(payload)).toString("base64url");
  return `${encoded}.${signEncoded(namespace, encoded)}`;
}

function verify<T extends { type: string; version: 1 }>(
  token: string,
  namespace: string,
  expectedType: T["type"],
  requesterUserId: string,
  companyId: string,
): T {
  if (typeof token !== "string" || token.length > MAX_TOKEN_LENGTH) {
    throw new Error("A confirmação desta prévia é inválida ou expirou. Gere uma nova prévia.");
  }
  const [encoded, signature, extra] = token.split(".");
  if (!encoded || !signature || extra) {
    throw new Error("A confirmação desta prévia é inválida ou expirou. Gere uma nova prévia.");
  }
  const expected = Buffer.from(signEncoded(namespace, encoded));
  const supplied = Buffer.from(signature);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    throw new Error("A confirmação desta prévia é inválida ou expirou. Gere uma nova prévia.");
  }

  let payload: T;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
  } catch {
    throw new Error("A confirmação desta prévia é inválida ou expirou. Gere uma nova prévia.");
  }
  if (
    payload.type !== expectedType ||
    payload.version !== TOKEN_VERSION ||
    !("expiresAt" in payload) ||
    typeof payload.expiresAt !== "number" ||
    payload.expiresAt <= Date.now() ||
    !("requesterUserId" in payload) ||
    payload.requesterUserId !== requesterUserId ||
    !("companyId" in payload) ||
    payload.companyId !== companyId ||
    !("batchId" in payload) ||
    typeof payload.batchId !== "string" ||
    !/^[a-f0-9-]{36}$/i.test(payload.batchId)
  ) {
    throw new Error("A confirmação desta prévia é inválida ou expirou. Gere uma nova prévia.");
  }
  return payload;
}

export function courtCsvRecordDigest(record: CourtCsvProcess): string {
  return createHash("sha256").update(canonicalJson(record)).digest("hex");
}

export function createCourtImportPreviewToken(input: {
  requesterUserId: string;
  companyId: string;
  cutoffDate: string | null;
  records: readonly CourtCsvProcess[];
  issues: readonly CourtCsvIssue[];
  groups: CourtImportPreviewClaims["groups"];
  includedRowNumbers: ReadonlySet<number>;
  reconciliation?: CourtImportPreviewClaims["reconciliation"];
}): string {
  const payload: CourtImportPreviewClaims = {
    type: "court-import-preview",
    version: TOKEN_VERSION,
    requesterUserId: input.requesterUserId,
    companyId: input.companyId,
    batchId: randomUUID(),
    expiresAt: Date.now() + PREVIEW_TTL_MS,
    cutoffDate: input.cutoffDate,
    rows: input.records.map((record) => ({
      rowNumber: record.rowNumber,
      digest: courtCsvRecordDigest(record),
      included: input.includedRowNumbers.has(record.rowNumber),
    })),
    groups: input.groups,
    issues: [...input.issues],
    ...(input.reconciliation ? { reconciliation: input.reconciliation } : {}),
  };
  return sign(payload, "preview");
}

export function verifyCourtImportPreviewToken(
  token: string,
  requesterUserId: string,
  companyId: string,
): CourtImportPreviewClaims {
  const claims = verify<CourtImportPreviewClaims>(
    token,
    "preview",
    "court-import-preview",
    requesterUserId,
    companyId,
  );
  if (!Array.isArray(claims.rows) || !Array.isArray(claims.groups) || !Array.isArray(claims.issues)) {
    throw new Error("A prévia está incompleta. Envie o arquivo novamente.");
  }
  return claims;
}

export function createCourtImportReadyToken(input: {
  requesterUserId: string;
  companyId: string;
  batchId: string;
  rows: CourtImportReadyClaims["rows"];
  reconciliation?: CourtReconciliationContext;
}): string {
  return sign<CourtImportReadyClaims>({
    type: "court-import-ready",
    version: TOKEN_VERSION,
    requesterUserId: input.requesterUserId,
    companyId: input.companyId,
    batchId: input.batchId,
    expiresAt: Date.now() + READY_TTL_MS,
    rows: input.rows,
    ...(input.reconciliation ? { reconciliation: input.reconciliation } : {}),
  }, "ready");
}

export function verifyCourtImportReadyToken(
  token: string,
  requesterUserId: string,
  companyId: string,
): CourtImportReadyClaims {
  const claims = verify<CourtImportReadyClaims>(
    token,
    "ready",
    "court-import-ready",
    requesterUserId,
    companyId,
  );
  if (!Array.isArray(claims.rows) || claims.rows.length === 0) {
    throw new Error("O lote validado está vazio. Gere uma nova prévia.");
  }
  return claims;
}

export function courtImportGroupId(identityKey: string): string {
  return `adv-${createHash("sha256").update(identityKey).digest("hex").slice(0, 24)}`;
}

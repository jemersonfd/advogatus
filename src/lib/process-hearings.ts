import type { Prisma } from "@prisma/client";
import { z } from "zod";
import type { CourtCsvHearing } from "./process-court-export";

const BRT_TIME_ZONE = "America/Fortaleza";
const BRT_UTC_OFFSET_MS = 3 * 60 * 60 * 1000;

export type ProcessHearingView = {
  id: string;
  startsAt: string | null;
  description: string | null;
  originalText: string | null;
};

export type ProcessHearingWrite = {
  startsAt: Date | null;
  description: string | null;
  originalText: string | null;
};

export type ProcessHearingSubmission = ProcessHearingWrite & { id?: string };

export type ProcessHearingMutationPlan = {
  updates: { id: string; data: ProcessHearingWrite }[];
  creates: ProcessHearingWrite[];
  deletes: string[];
};

export function parseBrtDateTimeLocal(value: string | null | undefined): Date | null {
  const input = String(value ?? "").trim();
  if (!input) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?$/.exec(input);
  if (!match) throw new Error("Data e hora da audiência inválidas.");

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? "0");
  const millisecond = Number((match[7] ?? "").padEnd(3, "0").slice(0, 3) || "0");
  if (year < 1) throw new Error("Data e hora da audiência inválidas.");

  const localAsUtc = new Date(Date.UTC(year, month - 1, day, hour, minute, second, millisecond));
  if (
    localAsUtc.getUTCFullYear() !== year ||
    localAsUtc.getUTCMonth() !== month - 1 ||
    localAsUtc.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    throw new Error("Data e hora da audiência inválidas.");
  }

  // The input is a BRT wall-clock value, not a browser/server-local timestamp.
  return new Date(localAsUtc.getTime() + BRT_UTC_OFFSET_MS);
}

export function formatBrtDateTimeInput(value: Date | string | null): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BRT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${byType.year}-${byType.month}-${byType.day}T${byType.hour}:${byType.minute}`;
}

export function formatBrtDateTimeDisplay(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Data/hora não informada";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: BRT_TIME_ZONE,
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

export function mapCourtCsvHearingToProcessHearing(hearing: CourtCsvHearing): ProcessHearingWrite {
  return {
    startsAt: parseBrtDateTimeLocal(hearing.startsAtLocal),
    description: hearing.description.trim() || null,
    originalText: hearing.originalValue || null,
  };
}

const submittedHearingSchema = z.object({
  id: z.string().trim().min(1).max(128).optional(),
  startsAtLocal: z.string().max(40).nullable().optional(),
  description: z.string().max(4000).nullable().optional(),
  originalText: z.string().max(8000).nullable().optional(),
});

export function parseProcessHearingSubmission(formData: FormData): ProcessHearingSubmission[] | null {
  if (!formData.has("hearingsJson")) return null;
  const raw = String(formData.get("hearingsJson") ?? "");
  if (raw.length > 500_000) throw new Error("Os dados das audiências excedem o limite permitido.");

  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    throw new Error("Formato das audiências inválido.");
  }
  const parsed = z.array(submittedHearingSchema).max(200).safeParse(decoded);
  if (!parsed.success) throw new Error("Uma ou mais audiências têm dados inválidos.");

  return parsed.data.flatMap((row) => {
    const local = row.startsAtLocal?.trim() ?? "";
    const description = row.description?.trim() || null;
    const originalText = row.originalText || null;
    const startsAt = parseBrtDateTimeLocal(local);
    if (!row.id && !startsAt && !description && !originalText) return [];
    return [{ id: row.id, startsAt, description, originalText }];
  });
}

export function buildProcessHearingMutationPlan(
  existingRows: readonly { id: string }[],
  submission: readonly ProcessHearingSubmission[],
): ProcessHearingMutationPlan {
  const existingIds = new Set(existingRows.map(({ id }) => id));
  const seenIds = new Set<string>();
  const updates: ProcessHearingMutationPlan["updates"] = [];
  const creates: ProcessHearingWrite[] = [];

  for (const row of submission) {
    const { id, ...data } = row;
    if (!id) {
      creates.push(data);
      continue;
    }
    if (!existingIds.has(id)) {
      throw new Error("Uma audiência informada não pertence a este processo.");
    }
    if (seenIds.has(id)) throw new Error("Uma audiência foi enviada mais de uma vez.");
    seenIds.add(id);
    updates.push({ id, data });
  }

  return {
    updates,
    creates,
    deletes: [...existingIds].filter((id) => !seenIds.has(id)),
  };
}

export async function applyProcessHearingMutationPlan(
  tx: Prisma.TransactionClient,
  processId: string,
  plan: ProcessHearingMutationPlan,
): Promise<void> {
  for (const update of plan.updates) {
    const result = await tx.processHearing.updateMany({
      where: { id: update.id, processId },
      data: update.data,
    });
    if (result.count !== 1) throw new Error("Audiência não pertence a este processo.");
  }
  if (plan.deletes.length > 0) {
    await tx.processHearing.deleteMany({
      where: { processId, id: { in: plan.deletes } },
    });
  }
  if (plan.creates.length > 0) {
    await tx.processHearing.createMany({
      data: plan.creates.map((hearing) => ({ ...hearing, processId })),
    });
  }
}

import crypto from "node:crypto";
import { formatCnj } from "@/lib/datajud";
import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/crypto";
import { normalizeCnj } from "@/lib/datajud";
import { requirePjeRequesterCredential } from "@/lib/pje-requester";

const TRACKING_URL = "https://tracking.production.judit.io/tracking";

function tokenFor(processId: string, trackingId: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET não configurado.");
  return crypto.createHmac("sha256", secret).update(`${processId}:${trackingId}`).digest("hex");
}

export function trackingCallbackUrl(processId: string, trackingId = "pending"): string {
  const base = process.env.NEXT_PUBLIC_APP_URL;
  if (!base) throw new Error("NEXT_PUBLIC_APP_URL não configurado.");
  const url = new URL(base);
  if (url.protocol !== "https:") throw new Error("NEXT_PUBLIC_APP_URL precisa usar HTTPS.");
  url.pathname = "/api/webhooks/judit";
  url.search = "";
  url.searchParams.set("process", processId);
  url.searchParams.set("tracking", trackingId);
  url.searchParams.set("token", tokenFor(processId, trackingId));
  return url.toString();
}

export function verifyTrackingToken(processId: string, trackingId: string, token: string): boolean {
  const expected = tokenFor(processId, trackingId);
  if (expected.length !== token.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token));
}

async function trackingRequest(apiKey: string, path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const response = await fetch(`${TRACKING_URL}${path}`, {
    ...init,
    headers: { "api-key": apiKey, "Content-Type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Judit Tracking retornou HTTP ${response.status}.`);
  return (await response.json()) as Record<string, unknown>;
}

export async function createJuditTracking(params: {
  apiKey: string;
  processId: string;
  formattedCnj: string;
  customerKey: string;
}): Promise<{ trackingId: string; status: string }> {
  const callbackUrl = trackingCallbackUrl(params.processId);
  const payload = {
    recurrence: 1,
    fixed_time: true,
    hour_range: 2,
    execution_minute: 0,
    with_attachments: true,
    callback_url: callbackUrl,
    search: {
      search_type: "lawsuit_cnj",
      search_key: formatCnj(params.formattedCnj),
      search_params: { credential: { customer_key: params.customerKey } },
    },
  };
  const result = await trackingRequest(params.apiKey, "", { method: "POST", body: JSON.stringify(payload) });
  const trackingId = typeof result.tracking_id === "string" ? result.tracking_id : null;
  if (!trackingId) throw new Error("A Judit não retornou o identificador do monitoramento.");
  return { trackingId, status: typeof result.status === "string" ? result.status : "created" };
}

export async function deleteJuditTracking(apiKey: string, trackingId: string): Promise<void> {
  const response = await fetch(`${TRACKING_URL}/${encodeURIComponent(trackingId)}`, {
    method: "DELETE",
    headers: { "api-key": apiKey, "Content-Type": "application/json" },
    cache: "no-store",
  });
  if (!response.ok && response.status !== 404) throw new Error(`Judit Tracking retornou HTTP ${response.status}.`);
}

export async function bindJuditTrackingCallback(apiKey: string, processId: string, trackingId: string): Promise<void> {
  await trackingRequest(apiKey, `/${encodeURIComponent(trackingId)}`, {
    method: "PATCH",
    body: JSON.stringify({ callback_url: trackingCallbackUrl(processId, trackingId) }),
  });
}

type TrackingProcess = {
  id: string;
  companyId: string;
  number: string | null;
  juditTrackingId: string | null;
  juditTrackingStatus: string | null;
  juditTrackingUpdatedAt: Date | null;
  juditTrackingRequesterId: string | null;
  company: { juditApiKey: string | null };
};

async function trackingProcess(processId: string): Promise<TrackingProcess | null> {
  return prisma.process.findUnique({
    where: { id: processId },
    select: {
      id: true, companyId: true, number: true,
      juditTrackingId: true, juditTrackingStatus: true, juditTrackingUpdatedAt: true,
      juditTrackingRequesterId: true,
      company: { select: { juditApiKey: true } },
    },
  });
}

/** Creates the mandatory Judit subscription. Network calls are intentionally outside DB transactions. */
export async function enrollJuditTracking(
  processId: string,
  requesterUserId?: string,
): Promise<{ trackingId: string; status: string; created: boolean }> {
  const process = await trackingProcess(processId);
  if (!process) throw new Error("Processo não encontrado.");
  if (
    process.juditTrackingId &&
    process.juditTrackingStatus !== "deleted" &&
    process.juditTrackingStatus !== "ERROR"
  ) {
    return { trackingId: process.juditTrackingId, status: process.juditTrackingStatus ?? "active", created: false };
  }
  if (process.juditTrackingId && process.juditTrackingStatus === "ERROR") {
    if (!process.company.juditApiKey) throw new Error("Credencial Judit não configurada.");
    if (requesterUserId && requesterUserId !== process.juditTrackingRequesterId) {
      throw new Error("Somente o usuário que iniciou este monitoramento pode repará-lo.");
    }
    const requester = await requirePjeRequesterCredential(
      requesterUserId ?? process.juditTrackingRequesterId,
      process.companyId,
    );
    const apiKey = decryptSecret(process.company.juditApiKey);
    try {
      await bindJuditTrackingCallback(apiKey, processId, process.juditTrackingId);
      await prisma.process.update({
        where: { id: processId },
        data: { juditTrackingStatus: "created", juditTrackingUpdatedAt: new Date() },
      });
      return { trackingId: process.juditTrackingId, status: "created", created: false };
    } catch {
      try {
        await deleteJuditTracking(apiKey, process.juditTrackingId);
      } catch {
        await prisma.process.update({
          where: { id: processId },
          data: { juditTrackingStatus: "ERROR", juditTrackingUpdatedAt: new Date() },
        });
        throw new Error(
          "O monitoramento remoto precisa de reparo, mas não pôde ser atualizado nem removido. Tente novamente mais tarde.",
        );
      }
      await prisma.process.update({
        where: { id: processId },
        data: { juditTrackingId: null, juditTrackingStatus: "ERROR", juditTrackingUpdatedAt: new Date() },
      });
      return enrollJuditTracking(processId, requester.userId);
    }
  }
  const requester = await requirePjeRequesterCredential(requesterUserId, process.companyId);
  const stale = new Date(Date.now() - 10 * 60 * 1000);
  const claim = await prisma.process.updateMany({
    where: {
      id: processId,
      juditTrackingId: null,
      OR: [
        { juditTrackingStatus: null },
        { juditTrackingStatus: "deleted" },
        { juditTrackingStatus: "ERROR" },
        { juditTrackingStatus: "PROVISIONING", juditTrackingUpdatedAt: { lt: stale } },
      ],
    },
    data: {
      juditTrackingStatus: "PROVISIONING",
      juditTrackingUpdatedAt: new Date(),
      juditTrackingRequesterId: requester.userId,
    },
  });
  if (!claim.count) {
    const current = await trackingProcess(processId);
    if (current?.juditTrackingId) return { trackingId: current.juditTrackingId, status: current.juditTrackingStatus ?? "active", created: false };
    throw new Error("O monitoramento deste processo já está sendo configurado. Tente novamente em alguns instantes.");
  }
  const cnj = process.number ? normalizeCnj(process.number) : null;
  if (!cnj) {
    await prisma.process.update({ where: { id: processId }, data: { juditTrackingStatus: "ERROR", juditTrackingUpdatedAt: new Date() } });
    throw new Error("Número CNJ inválido.");
  }
  if (!process.company.juditApiKey) {
    await prisma.process.update({ where: { id: processId }, data: { juditTrackingStatus: "ERROR", juditTrackingUpdatedAt: new Date() } });
    throw new Error("Credencial Judit não configurada.");
  }
  const apiKey = decryptSecret(process.company.juditApiKey);
  let remoteId: string | null = null;
  try {
    const remote = await createJuditTracking({
      apiKey,
      processId,
      formattedCnj: formatCnj(cnj),
      customerKey: requester.customerKey,
    });
    remoteId = remote.trackingId;
    await bindJuditTrackingCallback(apiKey, processId, remote.trackingId);
    await prisma.process.update({
      where: { id: processId },
      data: { juditTrackingId: remote.trackingId, juditTrackingStatus: remote.status, juditTrackingUpdatedAt: new Date() },
    });
    return { trackingId: remote.trackingId, status: remote.status, created: true };
  } catch (error) {
    let retainedRemoteId: string | null = null;
    if (remoteId) {
      try {
        await deleteJuditTracking(apiKey, remoteId);
      } catch {
        // Preserve the remote identity so a retry repairs or deletes the same
        // tracking instead of creating an unreferenced duplicate.
        retainedRemoteId = remoteId;
      }
    }
    await prisma.process.update({
      where: { id: processId },
      data: {
        juditTrackingId: retainedRemoteId,
        juditTrackingStatus: "ERROR",
        juditTrackingUpdatedAt: new Date(),
      },
    }).catch(() => undefined);
    throw error;
  }
}

/** Deletes the remote subscription first; local state is retained if deletion fails. */
export async function removeJuditTracking(processId: string): Promise<void> {
  const process = await trackingProcess(processId);
  if (!process?.juditTrackingId) return;
  if (!process.company.juditApiKey) throw new Error("Credencial Judit não configurada; o monitoramento remoto não foi removido.");
  await deleteJuditTracking(decryptSecret(process.company.juditApiKey), process.juditTrackingId);
  await prisma.process.update({
    where: { id: processId },
    data: { juditTrackingId: null, juditTrackingStatus: "deleted", juditTrackingUpdatedAt: new Date() },
  });
}

export async function replaceJuditTracking(
  processId: string,
  requesterUserId: string,
): Promise<{ trackingId: string; status: string }> {
  const process = await prisma.process.findUnique({
    where: { id: processId },
    select: { companyId: true },
  });
  if (!process) throw new Error("Processo não encontrado.");
  await requirePjeRequesterCredential(requesterUserId, process.companyId);
  await removeJuditTracking(processId);
  return enrollJuditTracking(processId, requesterUserId);
}
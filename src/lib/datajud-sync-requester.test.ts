import assert from "node:assert/strict";
import test from "node:test";
import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import type { PrismaClient } from "@prisma/client";
import { encryptSecret } from "./crypto";

test("PJe requester A→B, own-credential requirement, authorized jobs and stale callbacks never fall back or call paid providers", async (t) => {
  const proc = {
    id: "test-process", companyId: "office", number: "0844691-98.2025.8.15.0001",
    clientId: null, client: null, dataProviderOverride: "JUDIT", lastSyncProvider: "JUDIT",
    juditTrackingId: "tracking-A", juditTrackingRequesterId: "A", juditTrackingStatus: "active",
    juditRequestId: "request-A", juditRequestCnj: "0844691-98.2025.8.15.0001",
    juditRequestStartedAt: new Date(), juditRequestRequesterId: "A",
  };
  const updates: Record<string, unknown>[] = [];
  const calls: string[] = [];
  const users: string[] = [];
  let missingCredential: string | null = null;
  let cacheExists = true;
  let foreignUser: string | null = null;
  const update = async ({ data }: { data: Record<string, unknown> }) => {
    updates.push(data);
    return proc;
  };
  const companyLookup = async () => ({
    juditApiKey: encryptSecret("FAKE-TEST-API-KEY"), datajudApiKey: null, defaultDataProvider: "DATAJUD",
  });
  const userLookup = async ({ where }: { where: { id: string } }) => {
    users.push(where.id);
    if (where.id === foreignUser) return null;
    return {
      id: where.id, companyId: "office", role: "USER",
      pjeCredential: where.id === missingCredential ? null : {
        companyId: "office", status: "CONFIGURED", customerKey: `FAKE-CREDENTIAL-${where.id}`,
      },
    };
  };
  const tx = {
    $queryRaw: async () => [],
    process: { update },
    processStep: {
      count: async () => 0,
      deleteMany: async () => ({ count: 0 }),
      findMany: async () => [],
    },
  };
  // Prisma delegates are lazy proxies, so inject a complete test-only client
  // before importing the service. No database operation can reach the real DB.
  const globalClient = globalThis as unknown as { prisma?: PrismaClient };
  const previous = globalClient.prisma;
  globalClient.prisma = {
    process: { findUnique: async () => proc, update },
    company: { findUnique: companyLookup },
    user: { findFirst: userLookup },
    $transaction: async (callback: (value: typeof tx) => Promise<unknown>) => callback(tx),
  } as unknown as PrismaClient;
  t.after(() => { globalClient.prisma = previous; });
  const { runDatajudSyncForProcess } = await import("./datajud-sync");
  const { POST: trackingWebhook } = await import("../app/api/webhooks/judit/route");
  const callbackUrl = (trackingId: string) => {
    const signature = createHmac("sha256", process.env.AUTH_SECRET!)
      .update(`${proc.id}:${trackingId}`).digest("hex");
    const url = new URL("https://test.invalid/api/webhooks/judit");
    url.searchParams.set("process", proc.id);
    url.searchParams.set("tracking", trackingId);
    url.searchParams.set("token", signature);
    return url;
  };
  t.mock.method(globalThis, "fetch", async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const request = new Request(input, init);
    assert.equal(request.method, "GET", "No test may create a paid request.");
    if (request.url.startsWith("https://lawsuits.production.judit.io/lawsuits/")) {
      calls.push("cache");
      return new Response(cacheExists ? JSON.stringify({
        response_data: { tribunal_acronym: "TEST", steps: [] },
      }) : "", { status: cacheExists ? 200 : 404 });
    }
    if (request.url.endsWith("/requests/request-A")) {
      calls.push("poll-A");
      return new Response(JSON.stringify({ status: "pending" }), { status: 200 });
    }
    throw new Error("Unexpected network call blocked by the test.");
  });
  const reset = () => { calls.length = 0; users.length = 0; updates.length = 0; };

  const a = await runDatajudSyncForProcess(proc.id, "JUDIT", { requesterUserId: "A" });
  assert.equal(a.pending, true);
  assert.deepEqual(calls, ["poll-A"]);
  reset();
  const b = await runDatajudSyncForProcess(proc.id, "JUDIT", { requesterUserId: "B" });
  assert.equal(b.ok, true);
  assert.deepEqual(users, ["B"]);
  assert.deepEqual(calls, ["cache"]);
  assert.equal(updates.some((data) => [
    "caseClassDescription", "courtInstance", "judicialBody", "filingDate", "confidentialityLevel",
    "juditRequestRequesterId", "juditTrackingRequesterId",
  ].some((field) => field in data)), false, "Cache must not erase structured fields or replace original requester.");

  reset();
  cacheExists = false;
  const cacheMiss = await runDatajudSyncForProcess(proc.id, "JUDIT", { requesterUserId: "B" });
  assert.equal(cacheMiss.unavailable, true);
  assert.deepEqual(calls, ["cache"]);
  cacheExists = true;
  reset();
  missingCredential = "B";
  const noOwnCredential = await runDatajudSyncForProcess(proc.id, "JUDIT", { requesterUserId: "B" });
  assert.equal(noOwnCredential.unavailable, true);
  assert.match(noOwnCredential.error!, /credencial PJe válida.*usuário logado/);
  assert.deepEqual(users, ["B"]);
  assert.deepEqual(calls, []);
  missingCredential = null;
  reset();
  foreignUser = "B";
  const foreign = await runDatajudSyncForProcess(proc.id, "JUDIT", { requesterUserId: "B" });
  assert.equal(foreign.unavailable, true);
  assert.deepEqual(calls, []);
  foreignUser = null;
  reset();
  const noJobContext = await runDatajudSyncForProcess(proc.id, "JUDIT", { cacheOnly: true });
  assert.equal(noJobContext.unavailable, true);
  assert.match(noJobContext.error!, /solicitante autenticado/);
  assert.deepEqual(users, []);
  assert.deepEqual(calls, []);

  // A tracking job remains A even after B originates a later hot query.
  proc.juditRequestRequesterId = "B";
  proc.juditRequestId = "request-B";
  reset();
  const stale = await trackingWebhook(new NextRequest(callbackUrl("old-tracking"), {
    method: "POST", body: JSON.stringify({ status: "updated" }),
  }));
  assert.equal((await stale.json()).ignored, true);
  assert.equal(updates.length, 0);
  assert.deepEqual(calls, []);
  const callback = await trackingWebhook(new NextRequest(callbackUrl("tracking-A"), {
    method: "POST", body: JSON.stringify({ tracking_id: "tracking-A", status: "updated" }),
  }));
  assert.equal((await callback.json()).ok, true);
  assert.deepEqual(users, ["A"]);
  assert.deepEqual(calls, ["cache"]);
  reset();
  missingCredential = "A";
  const jobWithoutCredential = await trackingWebhook(new NextRequest(callbackUrl("tracking-A"), {
    method: "POST", body: JSON.stringify({ status: "updated" }),
  }));
  assert.equal((await jobWithoutCredential.json()).unavailable, true);
  assert.deepEqual(users, ["A"]);
  assert.deepEqual(calls, []);
});

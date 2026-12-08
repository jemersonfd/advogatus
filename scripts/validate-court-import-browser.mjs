/**
 * Development-only browser acceptance test.
 * Supply {"login":"...","password":"..."} on stdin, never in this file or a
 * persisted browser storage state. Real exports are validated but NEVER committed.
 */
import { chromium } from "playwright";
import { PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { basename } from "node:path";

const { WebSocket } = createRequire(import.meta.url)("next/dist/compiled/ws");

assert.notEqual(process.env.NODE_ENV, "production", "This test must never run in production.");
assert.ok(process.env.REPLIT_DEV_DOMAIN?.endsWith(".replit.dev"));
const credentials = JSON.parse(readFileSync(0, "utf8"));
assert.ok(credentials.login && credentials.password);
const db = new PrismaClient();
const originalIds = (await db.process.findMany({ select: { id: true } })).map((x) => x.id);
assert.equal(originalIds.length, 12);
const actor = await db.user.findFirst({
  where: { username: credentials.login }, select: { id: true, companyId: true, oab: true },
});
assert.ok(actor?.companyId);
const host = `${process.env.REPLIT_DEV_DOMAIN}:5000`;
const base = `https://${host}`;
let browser;
let page;
let stage = "launch";
let captureQaReady = false;
let activeUpload = null;
const cleanupIds = new Set();
const responseTasks = [];
const browserErrors = [];

async function resolveReviewGroups(modal) {
  const groups = modal.locator("article:has(select)");
  let largestScope = 0;
  for (let index = 0; index < await groups.count(); index++) {
    const group = groups.nth(index);
    const text = await group.innerText();
    largestScope = Math.max(largestScope, Number(text.match(/em (\d+) linha/)?.[1] ?? 0));
    const select = group.locator("select");
    if (/f[aá]bio/i.test(await group.locator("p").first().innerText())) {
      const option = select.locator("option").filter({ hasText: /Interno · F[aá]bio/i }).first();
      await select.selectOption(await option.getAttribute("value"));
    } else {
      // Explicit dry-run choice, never an automatic application-side fallback.
      await select.selectOption("EXTERNAL");
    }
    await group.getByRole("checkbox").check();
  }
  const unresolvedRows = modal.locator("article").filter({ hasText: "Sem correspondência interna segura." });
  for (let index = 0; index < await unresolvedRows.count(); index++) {
    await unresolvedRows.nth(index).getByRole("checkbox", { name: /F[aá]bio/i }).first().check();
  }
  return largestScope;
}

try {
  browser = await chromium.launch({
    executablePath: "/repl/tools/bin/chromium",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const context = await browser.newContext({
    viewport: { width: 1365, height: 900 }, serviceWorkers: "block",
  });
  await context.routeWebSocket(`${base.replace("https:", "wss:")}/**`, (socket) => {
    const url = new URL(socket.url());
    const peer = new WebSocket(`ws://127.0.0.1:5000${url.pathname}${url.search}`, {
      headers: { host, origin: base },
    });
    const queued = [];
    socket.onMessage((message) => {
      if (peer.readyState === WebSocket.OPEN) peer.send(message);
      else queued.push(message);
    });
    peer.on("open", () => { for (const message of queued) peer.send(message); });
    peer.on("message", (message, isBinary) => socket.send(isBinary ? message : message.toString()));
    peer.on("close", () => socket.close());
    peer.on("error", () => socket.close());
    socket.onClose(() => peer.close());
  });
  // Local transport only, preserving the actual HTTPS dev origin for Secure
  // cookies and Next server-action origin validation. This does not bypass auth.
  await context.route(`${base}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === "/api/push/send-reminders") {
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
      return;
    }
    if (/^\/api\/pje\//.test(url.pathname) || /\/judit-tracking$/.test(url.pathname)) {
      await route.abort();
      return;
    }
    let postData = request.postDataBuffer();
    const contentType = request.headers()["content-type"] ?? "";
    if (activeUpload && postData && contentType.startsWith("multipart/form-data")) {
      // CDP omits binary file bytes from intercepted multipart requests.
      // Restore only the exact file already selected in the real browser UI.
      const boundary = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/)?.slice(1).find(Boolean);
      const marker = postData.indexOf(Buffer.from(`filename="${basename(activeUpload)}"`));
      if (marker >= 0 && boundary) {
        const start = postData.indexOf(Buffer.from("\r\n\r\n"), marker) + 4;
        const end = postData.indexOf(Buffer.from(`\r\n--${boundary}`), start);
        assert.ok(start >= 4 && end >= start);
        postData = Buffer.concat([
          postData.subarray(0, start), readFileSync(activeUpload), postData.subarray(end),
        ]);
      }
    }
    const response = await route.fetch({
      url: `http://127.0.0.1:5000${url.pathname}${url.search}`,
      headers: {
        ...request.headers(), host, "x-forwarded-host": host, "x-forwarded-proto": "https",
      },
      maxRedirects: 0,
      ...(postData ? { postData } : {}),
    });
    await route.fulfill({ response });
  });
  page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", (error) => browserErrors.push(error.message));
  page.on("response", (response) => {
    if (!captureQaReady || !response.request().headers()["next-action"]) return;
    const task = (async () => {
      const text = await response.text();
      for (const match of text.matchAll(/[A-Za-z0-9_-]{100,}\.[A-Za-z0-9_-]{43}/g)) {
        try {
          const claim = JSON.parse(Buffer.from(match[0].split(".")[0], "base64url").toString());
          if (claim.type !== "court-import-ready" || claim.companyId !== actor.companyId) continue;
          for (const row of claim.rows) {
            cleanupIds.add(`csv_${createHash("sha256")
              .update(`${actor.companyId}:${claim.batchId}:${row.rowNumber}`).digest("hex")}`);
          }
        } catch { /* Non-token RSC content. */ }
      }
    })().catch(() => {});
    responseTasks.push(task);
  });

  stage = "login-dev";
  await page.goto(`${base}/almeida`, { waitUntil: "domcontentloaded" });
  await page.locator("#login").fill(credentials.login);
  await page.locator("#password").fill(credentials.password);
  await page.locator("button[type=submit]").first().click();
  await page.waitForURL("**/dashboard**", { timeout: 60_000 });
  await page.goto(`${base}/dashboard/processos`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((button) =>
    button.textContent?.trim() === "Importar Lote" &&
    Object.keys(button).some((key) => key.startsWith("__reactProps"))));
  await page.getByRole("button", { name: "Importar Lote", exact: true }).click();
  const modal = page.getByRole("dialog");
  stage = "real-upload-2.6MB";
  activeUpload = ".validation-data/almeida/PJe_COMPLETO_204_processos_2026-10-20.csv";
  await modal.locator("input[name=file]").setInputFiles(
    activeUpload,
  );
  assert.ok(await modal.locator("input[name=file]").evaluate((input) => input.files[0].size > 2_600_000));
  await modal.getByRole("button", { name: "Gerar prévia", exact: true }).click();
  await modal.getByText("204", { exact: true }).first().waitFor({ timeout: 90_000 });
  assert.equal(await modal.getByText("22830", { exact: true }).count(), 1);
  assert.equal(await modal.getByText("Advogado principal", { exact: false }).count(), 0);
  assert.equal(await resolveReviewGroups(modal), 202);
  stage = "real-validation-204-no-commit";
  await modal.getByRole("button", { name: "Validar resoluções", exact: true }).click();
  await modal.getByText("Todas as linhas incluídas passaram pela validação do servidor.", {
    exact: false,
  }).waitFor({ timeout: 180_000 });
  assert.equal(await db.process.count(), 12);
  await mkdir("generated-artifacts", { recursive: true });
  const summary = modal.locator("div.grid.grid-cols-2").first();
  await summary.screenshot({ path: "generated-artifacts/review-import-summary-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok((await modal.boundingBox()).width <= 390);
  await summary.screenshot({ path: "generated-artifacts/review-import-summary-mobile.png" });
  console.log(JSON.stringify({
    realPreview: { processes: 204, movements: 22830, identityScope: 202, validated: true, persisted: 0 },
    responsiveModal: true,
  }));

  await page.setViewportSize({ width: 1365, height: 900 });
  await modal.getByRole("button", { name: "Voltar ao arquivo", exact: true }).click();
  captureQaReady = true;
  stage = "qa-upload";
  activeUpload = ".validation-data/almeida/qa_importacao_processos.csv";
  await modal.locator("input[name=file]").setInputFiles(activeUpload);
  await modal.getByRole("button", { name: "Gerar prévia", exact: true }).click();
  await modal.getByText("Resolver identidades pendentes", { exact: true }).waitFor();
  await resolveReviewGroups(modal);
  stage = "qa-preflight";
  await modal.getByRole("button", { name: "Validar resoluções", exact: true }).click();
  await modal.getByText("Todas as linhas incluídas passaram pela validação do servidor.", {
    exact: false,
  }).waitFor();
  await Promise.all(responseTasks);
  assert.equal(cleanupIds.size, 2, "Exact signed QA command IDs must be captured before writing.");
  page.on("dialog", async (dialog) => {
    assert.ok(dialog.message().includes("2 novos processos"), "Never confirm a real export.");
    await dialog.accept();
  });
  stage = "qa-commit";
  await modal.getByRole("button", { name: "Confirmar importação de 2 processos", exact: true }).click();
  await modal.getByText("Resultado da confirmação", { exact: true }).waitFor({ timeout: 60_000 });
  assert.ok((await modal.innerText()).includes("2 importados · 0 com erro"));
  assert.equal(await db.process.count(), 14);
  const stored = await db.process.findMany({
    where: { id: { in: [...cleanupIds] } },
    select: {
      number: true, status: true, clientId: true, juditRequestId: true,
      juditTrackingId: true, nextDatajudSyncAt: true, assignees: { select: { userId: true } },
      externalLawyers: { select: { partyRepresentations: { select: { partyId: true } } } },
    },
  });
  assert.equal(stored.length, 2);
  assert.equal(stored[0].number, stored[1].number);
  assert.ok(stored.every((process) =>
    process.status === "ACTIVE" && !process.clientId && !process.juditRequestId &&
    !process.juditTrackingId && !process.nextDatajudSyncAt && process.assignees.length === 2 &&
    process.externalLawyers.some((lawyer) => lawyer.partyRepresentations.length === 2)));
  await summary.screenshot({ path: "generated-artifacts/review-qa-result-summary.png" });
  stage = "qa-detail";
  await page.goto(`${base}/dashboard/processos/${[...cleanupIds][0]}`, { waitUntil: "domcontentloaded" });
  await page.getByText("Advogados externos", { exact: true }).first().waitFor();
  assert.equal(browserErrors.length, 0, "No JavaScript page errors.");
  console.log(JSON.stringify({
    qaEndToEnd: {
      created: 2, repeatedCnjPreserved: true, internalAssigneesPerProcess: 2,
      externalMultipleParties: true, noProviderOrTracking: true, detailRendered: true,
    },
    browserErrors: browserErrors.length,
  }));
} catch (error) {
  console.error("BROWSER_REVIEW_FAILURE", stage, error.message);
  if (page) {
    console.error(JSON.stringify({
      dialogs: await page.getByRole("dialog").count(),
      fileInputs: await page.locator('input[type="file"]').count(),
      browserErrors,
      alerts: await page.getByRole("alert").allTextContents(),
    }));
  }
  process.exitCode = 1;
} finally {
  try {
    if (cleanupIds.size) {
      await db.process.deleteMany({
        where: { companyId: actor.companyId, id: { in: [...cleanupIds], notIn: originalIds } },
      });
    }
    const remainingProcesses = await db.process.count();
    const originalsPreserved = await db.process.count({ where: { id: { in: originalIds } } });
    assert.equal((await db.user.findUnique({ where: { id: actor.id }, select: { oab: true } }))?.oab, actor.oab);
    console.log(JSON.stringify({ cleanup: { remainingProcesses, originalsPreserved, rosterUnchanged: true } }));
    assert.equal(remainingProcesses, 12);
    assert.equal(originalsPreserved, 12);
  } finally {
    if (browser) await browser.close();
    await db.$disconnect();
  }
}

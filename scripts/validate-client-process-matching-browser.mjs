/**
 * Development-only acceptance test. Credentials arrive on stdin, never saved.
 * Synthetic records are always removed in finally; no provider calls.
 */
import { chromium } from "playwright";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";

assert.notEqual(process.env.NODE_ENV, "production");
assert.ok(process.env.REPLIT_DEV_DOMAIN?.endsWith(".replit.dev"));
const credentials = JSON.parse(readFileSync(0, "utf8"));
const db = new PrismaClient();
const { WebSocket } = createRequire(import.meta.url)("next/dist/compiled/ws");
const processIds = [];
const clientIds = [];
let browser;
const counts = async () => ({
  processes: await db.process.count(), steps: await db.processStep.count(),
  hearings: await db.processHearing.count(), users: await db.user.count(),
  interested: await db.processInterested.count(), assignees: await db.processAssignee.count(),
  notifications: await db.notification.count(), events: await db.calendarEvent.count(),
});
const before = await counts();
try {
  const actor = await db.user.findFirstOrThrow({
    where: { username: credentials.login, role: { in: ["USER", "MANAGER"] } },
    select: { id: true, companyId: true },
  });
  assert.ok(actor.companyId);
  const suffix = randomUUID();
  const name = `QA vínculo ${suffix.slice(0, 8)}`;
  // Pick a synthetic document absent from the existing database.
  const document = `9${Date.now().toString().slice(-10)}`;
  const existingDocuments = await db.processParty.findMany({ select: { document: true } });
  assert.ok(!existingDocuments.some(p => p.document?.replace(/\D/g, "") === document));
  for (const label of ["target", "existing"]) {
    const client = await db.user.create({ data: {
      name: label === "target" ? name : "QA cliente principal preservado",
      username: `qa-match-${label}-${suffix}`, passwordHash: "synthetic-no-login",
      role: "CLIENT", companyId: actor.companyId, cpfCnpj: label === "target" ? document : null,
    } });
    clientIds.push(client.id);
  }
  for (let index = 0; index < 2; index++) {
    const p = await db.process.create({ data: {
      title: `QA correspondência ${index + 1}`, number: "9999999-99.2026.8.15.9999",
      companyId: actor.companyId, clientId: index ? clientIds[1] : null,
      assignees: { create: { userId: actor.id } },
      parties: { create: { name: "QA parte sintética", pole: "PASSIVE", document } },
    } });
    processIds.push(p.id);
  }
  browser = await chromium.launch({ executablePath: "/repl/tools/bin/chromium", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 1365, height: 900 }, serviceWorkers: "block" });
  const host = `${process.env.REPLIT_DEV_DOMAIN}:5000`;
  const base = `https://${host}`;
  await context.routeWebSocket(`${base.replace("https:", "wss:")}/**`, socket => {
    const url = new URL(socket.url());
    const peer = new WebSocket(`ws://127.0.0.1:5000${url.pathname}${url.search}`, { headers: { host, origin: base } });
    const queued = [];
    socket.onMessage(message => { if (peer.readyState === WebSocket.OPEN) peer.send(message); else queued.push(message); });
    peer.on("open", () => { for (const message of queued) peer.send(message); });
    peer.on("message", (message, binary) => socket.send(binary ? message : message.toString()));
    peer.on("close", () => socket.close());
    peer.on("error", () => socket.close());
    socket.onClose(() => peer.close());
  });
  await context.route(`${base}/**`, async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.pathname === "/api/push/send-reminders" || /\/api\/pje\/|\/judit-tracking$/.test(url.pathname)) {
      await route.abort(); return;
    }
    const response = await route.fetch({
      url: `http://127.0.0.1:5000${url.pathname}${url.search}`,
      headers: { ...request.headers(), host, "x-forwarded-host": host, "x-forwarded-proto": "https" },
      maxRedirects: 0,
    });
    await route.fulfill({ response });
  });
  const page = await context.newPage();
  page.on("pageerror", error => console.error("QA browser error:", error.message));
  page.setDefaultTimeout(60000);
  await page.goto(`${base}/almeida`, { waitUntil: "domcontentloaded" });
  await page.locator("#login").fill(credentials.login);
  await page.locator("#password").fill(credentials.password);
  await page.locator("button[type=submit]").first().click();
  await page.waitForURL("**/dashboard**");
  await page.waitForLoadState("domcontentloaded");
  await page.goto(`${base}/dashboard/clientes`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some(button =>
    button.textContent?.includes("Buscar processos") &&
    Object.keys(button).some(key => key.startsWith("__reactProps"))));
  await page.getByPlaceholder(/Buscar por nome ou CPF/i).fill(name);
  await page.getByRole("button", { name: `Buscar processos para ${name}`, exact: true }).filter({ visible: true }).click();
  let modal = page.getByRole("dialog");
  await modal.waitFor();
  try { await modal.getByText("2 processos encontrados", { exact: false }).waitFor(); }
  catch (error) { console.error("QA modal diagnostic:", await modal.innerText().catch(() => "not visible")); throw error; }
  await modal.getByRole("button", { name: "Selecionar desta página" }).click();
  await modal.getByRole("button", { name: "Revisar vínculo (2)", exact: true }).click();
  assert.equal((await db.process.findUniqueOrThrow({ where: { id: processIds[0] } })).clientId, null, "confirmation has not mutated data");
  await modal.getByRole("button", { name: "Confirmar e conceder acesso" }).click();
  await modal.getByText("Vínculos concluídos", { exact: true }).waitFor();
  const first = await db.process.findUniqueOrThrow({ where: { id: processIds[0] } });
  const second = await db.process.findUniqueOrThrow({ where: { id: processIds[1] }, include: { interestedClients: true } });
  assert.equal(first.clientId, clientIds[0]);
  assert.equal(second.clientId, clientIds[1]);
  assert.equal(second.interestedClients[0].userId, clientIds[0]);
  await page.goto(`${base}/dashboard/clientes/${clientIds[0]}/processos`, { waitUntil: "domcontentloaded" });
  await page.getByText("QA correspondência 1", { exact: true }).waitFor();
  await page.getByText("QA correspondência 2", { exact: true }).waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some(button =>
    button.textContent?.includes("Buscar processos") &&
    Object.keys(button).some(key => key.startsWith("__reactProps"))));
  await page.getByRole("button", { name: `Buscar processos para ${name}`, exact: true }).click();
  modal = page.getByRole("dialog");
  try { await modal.getByText("2 processos encontrados", { exact: false }).waitFor(); }
  catch (error) { console.error("QA detail modal diagnostic:", await modal.innerText().catch(() => "not visible")); throw error; }
  assert.equal(await modal.getByRole("checkbox").count(), 2);
  assert.equal(await modal.locator('input[type="checkbox"]:disabled').count(), 2);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "mobile has no horizontal overflow");
  if (process.env.QA_SCREENSHOT_PATH) await page.screenshot({ path: process.env.QA_SCREENSHOT_PATH });
  console.log("PASS authenticated desktop/mobile UI; explicit confirmation; primary/interested; duplicate CNJ; detail lists both; repeated links disabled.");
} finally {
  if (browser) await browser.close();
  await db.$transaction(async tx => {
    await tx.process.deleteMany({ where: { id: { in: processIds } } });
    await tx.user.deleteMany({ where: { id: { in: clientIds } } });
  });
  const after = await counts();
  await db.$disconnect();
  assert.deepEqual(after, before, "QA cleanup preserved all baseline counts and no side effects");
  console.log("QA cleanup verified:", JSON.stringify(after));
}

/**
 * Dev-only authenticated acceptance test; credentials on stdin, no paid calls.
 * Only synthetic records are mutated and every fixture is removed in finally.
 */
import { chromium } from "playwright";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { WebSocket } = createRequire(import.meta.url)("next/dist/compiled/ws");
assert.notEqual(process.env.NODE_ENV, "production");
assert.ok(process.env.REPLIT_DEV_DOMAIN?.endsWith(".replit.dev"));
const credentials = JSON.parse(readFileSync(0, "utf8"));
const db = new PrismaClient();
const ids = [];
const marker = `QA agrupamento ${randomUUID().slice(0, 8)}`;
let browser;
const baseline = async () => ({
  processes: await db.process.count(), steps: await db.processStep.count(),
  groups: await db.processGroup.count(), assignees: await db.processAssignee.count(),
  hearings: await db.processHearing.count(), users: await db.user.count(),
  notifications: await db.notification.count(), events: await db.calendarEvent.count(),
});
const before = await baseline();
try {
  const actor = await db.user.findFirstOrThrow({ where: { username: credentials.login, role: { in: ["MANAGER", "USER"] } }, select: { id: true, companyId: true } });
  assert.ok(actor.companyId);
  for (let i = 0; i < 3; i++) {
    const p = await db.process.create({ data: {
      title: `${marker} registro ${i + 1}`, companyId: actor.companyId,
      number: "9999999-99.2026.5.13.9999", courtInstance: i === 1 ? "2" : "G1",
      dataProviderOverride: "DATAJUD",
      assignees: { create: { userId: actor.id } },
      parties: { create: { name: "QA parte sintética", pole: "ACTIVE" } },
      steps: { create: [
        { title: "QA movimento repetido", occurredAt: new Date("2026-01-01T12:00:00Z") },
        { title: "QA movimento repetido", occurredAt: new Date("2026-01-01T12:00:00Z") },
      ] },
    } });
    ids.push(p.id);
  }
  browser = await chromium.launch({ executablePath: "/repl/tools/bin/chromium", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 1365, height: 950 }, serviceWorkers: "block" });
  const host = `${process.env.REPLIT_DEV_DOMAIN}:5000`, base = `https://${host}`;
  await context.routeWebSocket(`${base.replace("https:", "wss:")}/**`, socket => {
    const url = new URL(socket.url()), queued = [];
    const peer = new WebSocket(`ws://127.0.0.1:5000${url.pathname}${url.search}`, { headers: { host, origin: base } });
    socket.onMessage(message => { if (peer.readyState === WebSocket.OPEN) peer.send(message); else queued.push(message); });
    peer.on("open", () => { for (const message of queued) peer.send(message); });
    peer.on("message", (message, binary) => socket.send(binary ? message : message.toString()));
    peer.on("close", () => socket.close());
    peer.on("error", () => socket.close());
    socket.onClose(() => peer.close());
  });
  await context.route(`${base}/**`, async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.pathname === "/api/push/send-reminders" || /\/api\/pje\/|\/judit-tracking$/.test(url.pathname)) { await route.abort(); return; }
    const response = await route.fetch({
      url: `http://127.0.0.1:5000${url.pathname}${url.search}`,
      headers: { ...request.headers(), host, "x-forwarded-host": host, "x-forwarded-proto": "https" }, maxRedirects: 0,
    });
    await route.fulfill({ response });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  const hydrate = () => page.waitForFunction(() => [...document.querySelectorAll("button")].some(b => b.textContent?.includes("Agrup") && Object.keys(b).some(k => k.startsWith("__reactProps"))));
  await page.goto(`${base}/almeida`, { waitUntil: "domcontentloaded" });
  await page.locator("#login").fill(credentials.login);
  await page.locator("#password").fill(credentials.password);
  await page.locator("button[type=submit]").first().click();
  await page.waitForURL("**/dashboard**");
  await page.waitForLoadState("domcontentloaded");
  await page.goto(`${base}/dashboard/processos/${ids[0]}`, { waitUntil: "domcontentloaded" });
  await hydrate();
  await page.getByRole("button", { name: "Agrupar processos", exact: true }).click();
  let modal = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Agrupar processos", exact: true }) });
  await modal.getByLabel("Título do agrupamento", { exact: true }).fill(marker);
  for (let i = 0; i < 3; i++) {
    const title = `${marker} registro ${i + 1}`;
    const checkbox = modal.getByRole("checkbox", { name: `Selecionar ${title}`, exact: true });
    await checkbox.waitFor();
    if (i) await checkbox.check();
    const card = checkbox.locator("xpath=../..");
    await card.locator("select").selectOption(i === 2 ? "OVERLAP" : "TRAMITATION");
    await card.getByLabel("Rótulo (obrigatório, até 100 caracteres)", { exact: true }).fill(["1º grau", "2º grau", "Registro sobreposto"][i]);
  }
  await modal.getByRole("button", { name: /Revisar/i }).click();
  assert.equal(await db.processGroup.count({ where: { title: marker } }), 0);
  const confirmation = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: /Confirmar/i }) });
  await confirmation.getByRole("button", { name: /Confirmar/i }).click();
  await page.getByRole("button", { name: "Gerenciar agrupamento", exact: true }).waitFor();
  const group = await db.processGroup.findFirstOrThrow({ where: { title: marker, companyId: actor.companyId }, include: { processes: { include: { _count: { select: { steps: true, parties: true, assignees: true } } } } } });
  assert.equal(group.processes.length, 3);
  assert.ok(group.processes.every(p => p._count.steps === 2 && p._count.parties === 1 && p._count.assignees === 1 && p.dataProviderOverride === "DATAJUD"));
  await page.getByRole("button", { name: /Visão geral/i }).click();
  await page.getByRole("heading", { name: marker, exact: true }).waitFor();
  assert.equal(await page.getByRole("link", { name: "Abrir registro", exact: true }).count(), 3);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "mobile overview has no horizontal overflow");
  if (process.env.QA_SCREENSHOT_PATH) await page.screenshot({ path: process.env.QA_SCREENSHOT_PATH });
  await page.setViewportSize({ width: 1365, height: 950 });
  await page.goto(`${base}/dashboard/processos/${ids[1]}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Gerenciar agrupamento", exact: true }).waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some(b => b.textContent?.includes("Gerenciar agrupamento") && Object.keys(b).some(k => k.startsWith("__reactProps"))));
  await page.getByText(`${marker} registro 2`, { exact: true }).first().waitFor();
  assert.equal(await page.getByText("QA movimento repetido", { exact: true }).count(), 2);
  await page.goto(`${base}/dashboard/processos`, { waitUntil: "domcontentloaded" });
  await page.getByPlaceholder(/Número, título/i).fill(marker);
  const row = page.locator("tbody tr").filter({ hasText: marker });
  await row.waitFor();
  assert.equal(await row.count(), 1, "group displayed once in main list");
  await page.goto(`${base}/dashboard/processos/${ids[2]}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some(b => b.textContent?.includes("Gerenciar agrupamento") && Object.keys(b).some(k => k.startsWith("__reactProps"))));
  await page.getByRole("button", { name: "Desvincular atual", exact: true }).click();
  const detach = page.getByRole("dialog");
  await detach.getByRole("button", { name: /Desvincular/i }).click();
  await page.getByRole("button", { name: "Agrupar processos", exact: true }).waitFor();
  assert.equal((await db.process.findUniqueOrThrow({ where: { id: ids[2] } })).groupId, null);
  assert.equal(await db.process.count({ where: { groupId: group.id } }), 2);
  console.log("PASS authenticated grouping/review/tabs/overview/list collapse/detach; mobile; records and duplicate movements preserved.");
} finally {
  if (browser) await browser.close();
  await db.$transaction(async tx => {
    await tx.process.deleteMany({ where: { id: { in: ids } } });
    await tx.processGroup.deleteMany({ where: { title: marker } });
  });
  const after = await baseline();
  await db.$disconnect();
  assert.deepEqual(after, before, "synthetic fixtures cleaned, baseline and side effects unchanged");
  console.log("QA cleanup:", JSON.stringify(after));
}

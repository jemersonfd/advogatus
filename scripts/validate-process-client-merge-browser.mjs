// Dev-only automatic merge E2E. Uses an isolated synthetic office; always cleans up.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { createRequire } from "node:module";
const { WebSocket } = createRequire(import.meta.url)("next/dist/compiled/ws");
assert.notEqual(process.env.REPLIT_DEPLOYMENT, "1");
assert.notEqual(process.env.NODE_ENV, "production");
assert.ok(process.env.REPLIT_DEV_DOMAIN?.endsWith(".replit.dev"));
const db = new PrismaClient();
const key = randomUUID();
const credentials = { login: `qa-auto-${key}`, password: randomUUID() };
const slug = `qa-auto-${key}`;
let officeId;
let browser;
const host = `${process.env.REPLIT_DEV_DOMAIN}:5000`;
const base = `https://${host}`;
const snapshot = async () => (await db.$queryRaw`SELECT
  (SELECT md5(coalesce(jsonb_agg(to_jsonb(p) ORDER BY id)::text, '')) FROM "Process" p) AS processes,
  (SELECT md5(coalesce(jsonb_agg(to_jsonb(u) ORDER BY id)::text, '')) FROM "User" u) AS users,
  (SELECT count(*)::int FROM "ProcessStep") AS movements,
  (SELECT count(*)::int FROM "ProcessHearing") AS hearings,
  (SELECT count(*)::int FROM "ProcessAssignee") AS assignees,
  (SELECT count(*)::int FROM "CalendarEvent") AS events,
  (SELECT count(*)::int FROM "Notification") AS notifications`)[0];
const before = await snapshot();
try {
  const office = await db.company.create({ data: { name: "QA Auto merge", cnpj: key, slug, state: "PB", city: "QA" } });
  officeId = office.id;
  const actor = await db.user.create({ data: {
    name: "QA Auto Lawyer", username: credentials.login, passwordHash: await bcrypt.hash(credentials.password, 10),
    role: "USER", companyId: office.id,
  } });
  const client = await db.user.create({ data: {
    name: "QA Auto Client", username: `qa-client-${key}`, passwordHash: "synthetic-no-login",
    role: "CLIENT", companyId: office.id, cpfCnpj: "123.456.789-09",
  } });
  const process = await db.process.create({ data: {
    title: "QA Automatic merge", companyId: office.id, caseClassDescription: "Execução fiscal",
    assignees: { create: { userId: actor.id } },
    parties: { create: { name: "QA represented party", document: client.cpfCnpj, pole: "PASSIVE",
      internalLawyerRepresentations: { create: { userId: actor.id } } } },
  } });
  browser = await chromium.launch({ executablePath: "/repl/tools/bin/chromium", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 1365, height: 980 }, serviceWorkers: "block" });
  await context.routeWebSocket(`${base.replace("https:", "wss:")}/**`, socket => {
    const url = new URL(socket.url()), queued = [];
    const peer = new WebSocket(`ws://127.0.0.1:5000${url.pathname}${url.search}`, { headers: { host, origin: base } });
    socket.onMessage(m => { if (peer.readyState === WebSocket.OPEN) peer.send(m); else queued.push(m); });
    peer.on("open", () => queued.splice(0).forEach(m => peer.send(m)));
    peer.on("message", (m, binary) => socket.send(binary ? m : m.toString()));
    peer.on("error", () => socket.close());
    peer.on("close", () => socket.close());
    socket.onClose(() => peer.close());
  });
  await context.route(`${base}/**`, async route => {
    const url = new URL(route.request().url());
    if (/\/api\/pje\/|\/judit-tracking$|\/api\/push\//.test(url.pathname)) return route.abort();
    const response = await route.fetch({
      url: `http://127.0.0.1:5000${url.pathname}${url.search}`,
      headers: { ...route.request().headers(), host, origin: base, "x-forwarded-host": host, "x-forwarded-proto": "https" },
      maxRedirects: 0,
    });
    await route.fulfill({ response });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  await page.goto(`${base}/${slug}`, { waitUntil: "domcontentloaded" });
  await page.locator("#login").fill(credentials.login);
  await page.locator("#password").fill(credentials.password);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL("**/dashboard", { timeout: 60000 });
  await page.goto(`${base}/dashboard/processos`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const button = document.querySelector('button[aria-label="Atualizar clientes e fases"]');
    return button && Object.keys(button).some(k => k.startsWith("__reactProps"));
  });
  const trigger = page.getByRole("button", { name: "Atualizar clientes e fases", exact: true });
  await trigger.click();
  const modal = page.getByRole("dialog");
  await modal.getByText("Atualização concluída", { exact: true }).waitFor();
  assert.equal(await modal.getByRole("checkbox").count(), 0, "no individual approval");
  assert.equal(await modal.getByRole("alert").count(), 0);
  const saved = await db.process.findUniqueOrThrow({ where: { id: process.id } });
  assert.equal(saved.clientId, client.id, "button applies client automatically");
  assert.equal(saved.phase, "EXECUCAO", "same click applies phase automatically");
  await page.setViewportSize({ width: 430, height: 932 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no mobile horizontal overflow");
  await page.keyboard.press("Escape");
  await modal.waitFor({ state: "hidden" });
  await trigger.click();
  await modal.getByText("Atualização concluída", { exact: true }).waitFor();
  assert.equal(await db.processInterested.count({ where: { processId: process.id } }), 0, "repeat does not duplicate primary as interested");
  console.log(JSON.stringify({ result: "PASS", automaticClientAndPhase: true, repeatIdempotent: true, mobileWidth: 430 }));
} finally {
  await browser?.close();
  try {
    if (officeId) await db.$transaction(async tx => {
      await tx.process.deleteMany({ where: { companyId: officeId } });
      await tx.user.deleteMany({ where: { companyId: officeId } });
      await tx.company.delete({ where: { id: officeId } });
    });
    assert.deepEqual(await snapshot(), before, "all fixtures removed, preexisting data unchanged");
    console.log("PASS: cleanup and preservation of existing data");
  } finally {
    await db.$disconnect();
  }
}

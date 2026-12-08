/**
 * Development-only authenticated UI test, synthetic CSVs only.
 * Credentials arrive transiently via stdin; no storageState/tokens/passwords are saved.
 */
import { chromium } from "playwright";
import { PrismaClient } from "@prisma/client";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { WebSocket } = createRequire(import.meta.url)("next/dist/compiled/ws");
assert.notEqual(process.env.NODE_ENV, "production");
assert.notEqual(process.env.REPLIT_DEPLOYMENT, "1");
assert.ok(process.env.REPLIT_DEV_DOMAIN?.endsWith(".replit.dev"));
const credentials = JSON.parse(readFileSync(0, "utf8"));
const db = new PrismaClient();
const marker = `QA-CNJ-${randomUUID()}`;
const cnjs = ["99999999920995139999", "88888888820995138888"];
const originals = await db.process.findMany({ select: { id: true } });
const originalIds = originals.map(p => p.id);
const originalGroups = (await db.processGroup.findMany({ select: { id: true } })).map(g => g.id);
const snapshot = async () => {
  const [r] = await db.$queryRaw`SELECT
    (SELECT md5(coalesce(jsonb_agg(to_jsonb(p) ORDER BY id)::text,'')) FROM "Process" p) hash,
    (SELECT count(*)::int FROM "Process") processes, (SELECT count(*)::int FROM "ProcessStep") movements,
    (SELECT count(*)::int FROM "ProcessHearing") hearings, (SELECT count(*)::int FROM "User") users,
    (SELECT count(*)::int FROM "ProcessAssignee") assignees,
    (SELECT count(*)::int FROM "CalendarEvent") events, (SELECT count(*)::int FROM "Notification") notifications,
    (SELECT count(*)::int FROM "ProcessTransferReceipt") receipts`;
  return r;
};
const before = await snapshot();
const actor = await db.user.findFirstOrThrow({ where: { username: credentials.login }, select: { id: true, companyId: true, name: true, oab: true } });
assert.ok(actor.companyId);
assert.equal(await db.process.count({ where: { companyId: actor.companyId, number: { in: cnjs } } }), 0);
let browser, clientId, stage = "setup", activeUpload;
const columns = [
  "numero_processo", "titulo", "vara", "jurisdicao", "distribuido_em", "ultimo_movimento", "status", "movimentacoes",
  "classe_judicial", "assuntos", "autuacao", "ultima_distribuicao", "valor_da_causa", "segredo_justica",
  "juizo_100_digital", "justica_gratuita", "tutela_liminar", "prioridade", "orgao_julgador", "cargo_judicial",
  "competencia", "polo_ativo", "polo_passivo", "advogados_polo_ativo", "advogados_polo_passivo",
  "outros_participantes", "dados_adicionais", "dados_complementares_coletados",
];
const quote = v => `"${String(v ?? "").replaceAll('"', '""')}"`;
const csv = rows => Buffer.from([columns.join(";"), ...rows.map(r => columns.map(c => quote(r[c])).join(";"))].join("\n"));
function data(number, grade) {
  return {
    numero_processo: number, titulo: marker, distribuido_em: "21/10/2026", ultima_distribuicao: "22/10/2026",
    valor_da_causa: "2,02", classe_judicial: "Classe QA", assuntos: JSON.stringify(["QA assunto"]),
    movimentacoes: JSON.stringify([0, 1].map(() => ({ data: "21/10/2026 11:30", descricao: "Movimento repetido QA" }))),
    advogados_polo_ativo: JSON.stringify([{ nome: actor.name, oab: actor.oab }]),
    dados_adicionais: JSON.stringify({ instancia: grade, tribunal: "TRT13" }),
  };
}
try {
  const client = await db.user.create({ data: { name: marker, username: `qa-cnj-client-${randomUUID()}`, role: "CLIENT",
    companyId: actor.companyId, passwordHash: "synthetic-disabled-login" } });
  clientId = client.id;
  const target = await db.process.create({ data: {
    title: `${marker} original`, number: cnjs[0], courtInstance: "G1", status: "CLOSED",
    companyId: actor.companyId, clientId: client.id, caseValue: "10.01",
    assignees: { create: { userId: actor.id } },
    steps: { create: { title: "Movimento repetido QA", occurredAt: new Date("2026-10-21T14:30:00Z"), visibleToClient: true } },
    processDocuments: { create: { name: "QA existing file", objectKey: "/qa/synthetic", uploadedById: actor.id } },
  } });
  const rows = [
    data(cnjs[0], "G1"), data(cnjs[0], "G2"), data(cnjs[0], "G2"),
    data(cnjs[0], null), data(cnjs[1], "G1"), data(cnjs[1], "G2"),
  ];
  const smallCsv = csv(rows);
  browser = await chromium.launch({ executablePath: "/repl/tools/bin/chromium", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const context = await browser.newContext({ viewport: { width: 1365, height: 980 }, serviceWorkers: "block" });
  const host = `${process.env.REPLIT_DEV_DOMAIN}:5000`, base = `https://${host}`;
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
    const request = route.request(), url = new URL(request.url());
    if (url.pathname === "/api/push/send-reminders" || /\/api\/pje\/|\/judit-tracking$/.test(url.pathname)) {
      await route.abort(); return;
    }
    let postData = request.postDataBuffer();
    const contentType = request.headers()["content-type"] ?? "";
    if (postData && activeUpload && contentType.includes("multipart/form-data")) {
      const filename = postData.indexOf(Buffer.from('filename="'));
      if (filename >= 0) {
        const start = postData.indexOf(Buffer.from("\r\n\r\n"), filename) + 4;
        const boundary = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/);
        const end = postData.indexOf(Buffer.from(`\r\n--${boundary?.[1] ?? boundary?.[2]}`), start);
        assert.ok(start >= 4 && end >= start);
        postData = Buffer.concat([postData.subarray(0, start), activeUpload, postData.subarray(end)]);
      }
    }
    const response = await route.fetch({
      url: `http://127.0.0.1:5000${url.pathname}${url.search}`,
      headers: { ...request.headers(), host, "x-forwarded-host": host, "x-forwarded-proto": "https" },
      maxRedirects: 0, ...(postData ? { postData } : {}),
    });
    await route.fulfill({ response });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  page.on("dialog", dialog => dialog.accept());
  stage = "login";
  await page.goto(`${base}/almeida`, { waitUntil: "domcontentloaded" });
  await page.locator("#login").fill(credentials.login);
  await page.locator("#password").fill(credentials.password);
  await page.locator("button[type=submit]").first().click();
  await page.waitForURL("**/dashboard**");
  async function upload(buffer) {
    await page.goto(`${base}/dashboard/processos`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => [...document.querySelectorAll("button")].some(b =>
      b.textContent?.includes("Importar Lote") && Object.keys(b).some(k => k.startsWith("__reactProps"))));
    await page.getByRole("button", { name: "Importar Lote", exact: true }).click();
    const modal = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Importar processos em lote", exact: true }) });
    activeUpload = buffer;
    await modal.locator('input[type="file"]').setInputFiles({ name: "qa-cnj.csv", mimeType: "text/csv", buffer });
    await modal.getByRole("button", { name: /Gerar prévia/ }).click();
    await modal.getByText("Conferir reconciliação dos processos", { exact: true }).waitFor();
    return modal;
  }
  async function resolveUnknown(modal) {
    // Parser row numbers include the header; CSV data row four is line five.
    const card = modal.locator("article").filter({ hasText: "Linha 5 · CNJ" });
    await card.locator("select").selectOption(`complement:${target.id}`);
  }
  async function commit(modal) {
    await modal.getByRole("button", { name: "Validar resoluções", exact: true }).click();
    await modal.getByRole("button", { name: /^Confirmar \d/ }).waitFor();
    await modal.getByRole("button", { name: /^Confirmar \d/ }).click();
    await modal.getByRole("button", { name: "Concluir", exact: true }).waitFor({ timeout: 180000 });
    const text = await modal.innerText();
    assert.ok(!text.includes("Tentar novamente os lotes com erro"), text.slice(-1200));
  }
  stage = "six-row-preview";
  let modal = await upload(smallCsv);
  assert.equal(await modal.getByRole("button", { name: "Validar resoluções" }).isDisabled(), true, "unknown grade requires explicit decision");
  await resolveUnknown(modal);
  assert.equal(await modal.getByRole("button", { name: "Validar resoluções" }).isEnabled(), true);
  stage = "six-row-commit-cross-chunk";
  await commit(modal);
  const qa = await db.process.findMany({ where: { companyId: actor.companyId, number: { in: cnjs } },
    include: { steps: true, assignees: true, processDocuments: true } });
  assert.equal(qa.length, 4);
  assert.ok(qa.every(p => p.steps.length === 2 && p.assignees.length === 1));
  const existing = qa.find(p => p.id === target.id);
  assert.equal(existing.title, `${marker} original`);
  assert.equal(existing.clientId, clientId);
  assert.equal(existing.caseValue.toFixed(2), "10.01");
  assert.equal(existing.status, "CLOSED");
  assert.equal(existing.processDocuments.length, 1);
  assert.equal(existing.steps.filter(s => s.visibleToClient).length, 1);
  assert.equal(new Set(qa.map(p => p.groupId)).size, 2);
  const afterFirst = await snapshot();
  await modal.getByRole("button", { name: "Concluir", exact: true }).click();
  stage = "second-upload-same-csv";
  modal = await upload(smallCsv);
  await resolveUnknown(modal);
  await commit(modal);
  const afterSecond = await snapshot();
  assert.equal(afterSecond.processes, afterFirst.processes);
  assert.equal(afterSecond.movements, afterFirst.movements);
  assert.equal(afterSecond.hearings, afterFirst.hearings);
  await modal.getByRole("button", { name: "Concluir", exact: true }).click();
  stage = "204-rows-large-upload-preview-only";
  const largeRows = Array.from({ length: 204 }, (_, i) => ({
    ...data(`${String(7000000 + i)}9920995139999`, "G1"),
    dados_complementares_coletados: JSON.stringify({ ignored_capture_metadata: "x".repeat(13000) }),
  }));
  const largeCsv = csv(largeRows);
  assert.ok(largeCsv.length > 2.6 * 1024 * 1024 && largeCsv.length < 5 * 1024 * 1024);
  modal = await upload(largeCsv);
  assert.equal(await modal.locator("article").filter({ hasText: "Instância no arquivo:" }).count(), 204);
  await page.setViewportSize({ width: 430, height: 932 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  assert.deepEqual(await snapshot(), afterSecond, "large-file preview is read only");
  console.log(JSON.stringify({ result: "PASS", rowsCommitted: 6, resultingCases: 2, resultingTramitations: 4,
    repeatUploadAddedProcesses: 0, repeatUploadAddedMovements: 0, previewOnlyRecords: 204, previewBytes: largeCsv.length }));
} catch (error) {
  console.error(`Browser stage: ${stage}`);
  throw error;
} finally {
  await browser?.close();
  await db.$transaction(async tx => {
    const qa = await tx.process.findMany({ where: { companyId: actor.companyId, number: { in: cnjs }, id: { notIn: originalIds } },
      select: { id: true, groupId: true } });
    await tx.process.deleteMany({ where: { id: { in: qa.map(p => p.id) } } });
    await tx.processGroup.deleteMany({ where: { id: {
      in: qa.map(p => p.groupId).filter(Boolean), notIn: originalGroups,
    } } });
    if (clientId) await tx.user.delete({ where: { id: clientId } });
  });
  const after = await snapshot();
  assert.deepEqual(after, before, "all original records, counts and fixtures preserved/cleaned");
  console.log(`QA cleanup: ${JSON.stringify(after)}`);
  await db.$disconnect();
}

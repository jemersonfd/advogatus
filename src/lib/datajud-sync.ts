/**
 * Sincronização entre `Process` e a API Pública DataJud (CNJ).
 *
 * Esta camada substitui o antigo `PjeProcess` — agora a "capa" do DataJud
 * e as movimentações importadas vivem diretamente no `Process` e em
 * `ProcessStep` (com `source = "DATAJUD"`). Qualquer processo cujo
 * `number` seja um CNJ válido é elegível para sincronização automática
 * via cron a cada ~2h, respeitando a janela de silêncio 22h–06h.
 */

import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/crypto";
import {
  fetchDatajudByCnj,
  parseCnj,
  resolveApiKey,
  type DatajudHit,
} from "@/lib/datajud";
import { sendCompanyEmail } from "@/lib/email";
import crypto from "node:crypto";

/** Janela alvo para próxima sincronização (~2 horas). */
function nextWindow(now: Date): Date {
  return new Date(now.getTime() + 2 * 60 * 60 * 1000);
}

/** Hash determinístico para deduplicar movimentações importadas. */
function hashMovement(codigo: number | null | undefined, nome: string, dataHora: Date): string {
  const h = crypto.createHash("sha256");
  h.update(String(codigo ?? ""));
  h.update("|");
  h.update(nome);
  h.update("|");
  h.update(dataHora.toISOString());
  return h.digest("hex");
}

/** Decifra a chave da empresa (se houver) ou retorna null. */
async function getCompanyKey(companyId: string): Promise<string | null> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { datajudApiKey: true },
  });
  if (!company?.datajudApiKey) return null;
  try {
    return decryptSecret(company.datajudApiKey);
  } catch (err) {
    console.error("[datajud-sync] falha ao decifrar chave da empresa", err);
    return null;
  }
}

export type SyncResult = {
  ok: boolean;
  newMovements: number;
  error?: string;
};

/**
 * Sincroniza UM processo com o DataJud.
 *
 * - Insere movimentações novas como `ProcessStep` com `source = "DATAJUD"`
 *   e `visibleToClient = true` (igual ao comportamento da Fase 1: o
 *   escritório pode ocultar pontualmente clicando no "olho").
 * - Atualiza a capa cacheada do processo (classe, assuntos, órgão...).
 * - Reagenda `nextDatajudSyncAt` para ~2h adiante (independentemente do
 *   resultado, para evitar tempestade de retentativas).
 * - Registra a última falha em `lastDatajudError` quando houver — NÃO
 *   lança, apenas devolve `ok:false` para o chamador.
 */
export async function runDatajudSyncForProcess(processId: string): Promise<SyncResult> {
  const proc = await prisma.process.findUnique({
    where: { id: processId },
    select: {
      id: true,
      companyId: true,
      number: true,
      tribunalAlias: true,
      clientId: true,
      assignees: { select: { userId: true } },
    },
  });
  if (!proc) return { ok: false, newMovements: 0, error: "Processo não encontrado." };

  const cnj = proc.number ? parseCnj(proc.number) : null;
  if (!cnj) {
    await prisma.process.update({
      where: { id: proc.id },
      data: {
        lastDatajudError:
          "Número CNJ inválido — não é possível consultar o DataJud.",
        nextDatajudSyncAt: nextWindow(new Date()),
      },
    });
    return { ok: false, newMovements: 0, error: "CNJ inválido" };
  }

  const companyKey = await getCompanyKey(proc.companyId);
  const apiKey = resolveApiKey({ fromCompany: companyKey });
  if (!apiKey) {
    const msg =
      "Chave da API DataJud não configurada. Configure em Configurações → Integração PJe ou defina DATAJUD_API_KEY_DEFAULT no servidor.";
    await prisma.process.update({
      where: { id: proc.id },
      data: { lastDatajudError: msg, nextDatajudSyncAt: nextWindow(new Date()) },
    });
    return { ok: false, newMovements: 0, error: msg };
  }

  let result;
  try {
    result = await fetchDatajudByCnj({ cnj, apiKey, size: 1 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao consultar DataJud";
    await prisma.process.update({
      where: { id: proc.id },
      data: {
        lastDatajudError: msg.slice(0, 400),
        nextDatajudSyncAt: nextWindow(new Date()),
      },
    });
    return { ok: false, newMovements: 0, error: msg };
  }

  const hit: DatajudHit | undefined = result.hits[0];
  if (!hit) {
    await prisma.process.update({
      where: { id: proc.id },
      data: {
        lastDatajudError:
          "Processo não encontrado na base do DataJud para este tribunal.",
        lastDatajudSyncAt: new Date(),
        nextDatajudSyncAt: nextWindow(new Date()),
      },
    });
    return { ok: false, newMovements: 0, error: "Não encontrado" };
  }

  const movimentos = (hit.movimentos ?? [])
    .filter((m) => m.dataHora && m.nome)
    .map((m) => ({
      codigo: m.codigo ?? null,
      nome: String(m.nome).slice(0, 500),
      dataHora: new Date(m.dataHora!),
    }))
    .filter((m) => !Number.isNaN(m.dataHora.getTime()));

  const candidates = movimentos.map((m) => ({
    ...m,
    hash: hashMovement(m.codigo, m.nome, m.dataHora),
  }));

  const hashes = candidates.map((c) => c.hash);
  const existing = hashes.length
    ? await prisma.processStep.findMany({
        where: { processId: proc.id, externalHash: { in: hashes } },
        select: { externalHash: true },
      })
    : [];
  const existingSet = new Set(existing.map((e) => e.externalHash));
  const toInsert = candidates.filter((c) => !existingSet.has(c.hash));

  // sortOrder para movimentações DATAJUD = epoch (segundos) da dataHora.
  // Manuais existentes têm sortOrder pequeno (1..N) — a UI ordena por
  // occurredAt desc, então o sortOrder serve apenas como tiebreaker.
  await prisma.$transaction([
    ...(toInsert.length > 0
      ? [
          prisma.processStep.createMany({
            data: toInsert.map((c) => ({
              processId: proc.id,
              title: c.nome,
              description: null,
              occurredAt: c.dataHora,
              visibleToClient: true,
              source: "DATAJUD",
              externalCode: c.codigo,
              externalHash: c.hash,
              sortOrder: Math.floor(c.dataHora.getTime() / 1000),
            })),
            skipDuplicates: true,
          }),
        ]
      : []),
    prisma.process.update({
      where: { id: proc.id },
      data: {
        tribunalAlias: cnj.alias,
        tribunal: cnj.tribunalLabel,
        pjeClasse: hit.classe?.nome ?? null,
        pjeAssuntos:
          (hit.assuntos ?? [])
            .map((a) => a?.nome)
            .filter(Boolean)
            .join(" · ") || null,
        pjeOrgaoJulgador: hit.orgaoJulgador?.nome ?? null,
        pjeGrau: hit.grau ?? null,
        pjeFormato: hit.formato?.nome ?? null,
        pjeSistema: hit.sistema?.nome ?? null,
        pjeNivelSigilo: hit.nivelSigilo ?? null,
        pjeDataAjuizamento: (() => {
          if (!hit.dataAjuizamento) return null;
          const d = new Date(hit.dataAjuizamento);
          return isNaN(d.getTime()) ? null : d;
        })(),
        lastDatajudSyncAt: new Date(),
        lastDatajudError: null,
        nextDatajudSyncAt: nextWindow(new Date()),
      },
    }),
  ]);

  if (toInsert.length > 0) {
    await notifyMovements(proc.id, toInsert.length);
  }

  return { ok: true, newMovements: toInsert.length };
}

/**
 * Notifica responsáveis e cliente vinculado sobre novas movimentações.
 * Falhas silenciosas — não bloqueiam a sincronização.
 *
 * E-mail é enviado para TODOS os destinatários sem filtrar por
 * `User.notificationsEnabled` — movimentação processual é informação
 * operacional crítica.
 */
async function notifyMovements(processId: string, count: number): Promise<void> {
  try {
    const proc = await prisma.process.findUnique({
      where: { id: processId },
      select: {
        id: true,
        companyId: true,
        number: true,
        title: true,
        tribunal: true,
        clientId: true,
        assignees: { select: { userId: true } },
      },
    });
    if (!proc) return;

    const recipients = new Set<string>();
    for (const a of proc.assignees) recipients.add(a.userId);
    if (proc.clientId) recipients.add(proc.clientId);
    if (recipients.size === 0) return;

    const refLabel = proc.number ?? proc.title;
    const title = `Nova movimentação no processo ${refLabel}`;
    const message =
      count === 1
        ? "Foi registrada 1 nova movimentação no DataJud."
        : `Foram registradas ${count} novas movimentações no DataJud.`;
    const link = `/dashboard/processos/${proc.id}`;

    await prisma.notification
      .createMany({
        data: Array.from(recipients).map((uid) => ({
          userId: uid,
          type: "PJE_MOVEMENT",
          title,
          message,
          link,
        })),
        skipDuplicates: true,
      })
      .catch((err) => console.error("[datajud-sync] notifications failed", err));

    const emailRecipients = await prisma.user.findMany({
      where: {
        id: { in: Array.from(recipients) },
        email: { not: null },
      },
      select: { id: true, email: true },
    });

    if (emailRecipients.length > 0) {
      const tribunalSuffix = proc.tribunal ? ` (${proc.tribunal})` : "";
      const html = `<p>Olá!</p><p>${message}</p><p>Processo: <strong>${refLabel}</strong>${tribunalSuffix}.</p><p>Acesse o portal do escritório para ver os detalhes.</p>`;
      const text = `${message} Processo ${refLabel}${tribunalSuffix}.`;

      await Promise.all(
        emailRecipients.map(async (u) => {
          if (!u.email) return;
          try {
            await sendCompanyEmail({
              companyId: proc.companyId,
              to: u.email,
              subject: title,
              html,
              text,
            });
          } catch (err) {
            console.error(`[datajud-sync] e-mail para ${u.id} falhou`, err);
          }
        })
      );
    }
  } catch (err) {
    console.error("[datajud-sync] notifyMovements falhou", err);
  }
}

/**
 * Sincronização processual com DataJud e Judit.
 *
 * O nome do módulo é mantido para compatibilidade com os pontos de chamada
 * existentes; o contrato abaixo escolhe a fonte no servidor.
 */

import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/crypto";
import { fetchDatajudByCnj, formatCnj, normalizeCnj, parseCnj, resolveApiKey } from "@/lib/datajud";
import {
  fetchJuditByCnj,
  downloadJuditAttachment,
  pollJuditHotQuery,
  startJuditHotQuery,
  type JuditHit,
} from "@/lib/judit";
import { uploadObjectBuffer } from "@/lib/object-storage";
import { sendCompanyEmail } from "@/lib/email";
import { requirePjeRequesterCredential } from "@/lib/pje-requester";
import {
  DATA_PROVIDERS,
  externalMovementHash,
  isDataProvider,
  juditMovementMinuteKey,
  providerAvailability,
  resolveProcessDataProvider,
  resolveSyncProvider,
  shouldCheckJuditCache,
  type DataProvider,
  type ProviderAvailability,
} from "@/lib/process-sync-contract";

export { DATA_PROVIDERS, type DataProvider, type ProviderAvailability } from "@/lib/process-sync-contract";

export type SyncResult = {
  ok: boolean;
  newMovements: number;
  unavailable?: boolean;
  provider?: DataProvider;
  pending?: boolean;
  pendingKind?: "query" | "attachments";
  pendingAttachments?: number;
  error?: string;
};

type SyncMovement = {
  code: number | null;
  externalId: string | null;
  title: string;
  description: string | null;
  occurredAt: Date;
  visibleToClient: boolean;
};

type NormalizedSync = {
  found: boolean;
  tribunal: string | null;
  tribunalAlias?: string | null;
  metadata: Record<string, string>;
  movements: SyncMovement[];
  attachments?: JuditHit["attachments"];
};

function buildJuditSync(hit: JuditHit): NormalizedSync {
  return {
    found: true,
    tribunal: hit.tribunal,
    metadata: hit.metadata,
    movements: hit.movements,
    attachments: hit.attachments,
  };
}

async function getOrStartJuditRequest(params: {
  processId: string;
  formattedCnj: string;
  apiKey: string;
  requesterUserId: string;
  customerKey: string;
}): Promise<{ requestId: string; created: boolean }> {
  const { processId, formattedCnj, apiKey, requesterUserId, customerKey } = params;
  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`
        SELECT "id"
        FROM "Process"
        WHERE "id" = ${processId}
        FOR UPDATE
      `;
      const current = await tx.process.findUnique({
        where: { id: processId },
        select: {
          number: true,
          juditRequestId: true,
          juditRequestStartedAt: true,
          juditRequestCnj: true,
          juditRequestRequesterId: true,
        },
      });
      if (!current?.number) {
        throw new Error("Processo sem número CNJ para iniciar a consulta quente.");
      }
      const currentNormalized = normalizeCnj(current.number);
      if (!currentNormalized || formatCnj(currentNormalized) !== formattedCnj) {
        throw new Error("O número CNJ foi alterado durante a sincronização. Tente novamente.");
      }

      const now = new Date();
      const age = current.juditRequestStartedAt
        ? now.getTime() - current.juditRequestStartedAt.getTime()
        : Number.POSITIVE_INFINITY;
      if (
        current.juditRequestId &&
        current.juditRequestCnj === formattedCnj &&
        age < 24 * 60 * 60 * 1000
      ) {
        if (current.juditRequestRequesterId !== requesterUserId) {
          throw new Error("Esta consulta foi iniciada por outro usuário. Aguarde a consulta atual ou tente novamente após sua expiração.");
        }
        return { requestId: current.juditRequestId, created: false };
      }

      const requestId = await startJuditHotQuery({
        formattedCnj,
        apiKey,
        customerKey,
      });
      await tx.process.update({
        where: { id: processId },
        data: {
          juditRequestId: requestId,
          juditRequestStartedAt: now,
          juditRequestCnj: formattedCnj,
          juditRequestRequesterId: requesterUserId,
          lastProviderError: null,
        },
      });
      return { requestId, created: true };
    },
    { maxWait: 30_000, timeout: 30_000 }
  );
}

function legacyDatajudHash(code: number | null, title: string, occurredAt: Date): string {
  const hash = crypto.createHash("sha256");
  hash.update(String(code ?? ""));
  hash.update("|");
  hash.update(title);
  hash.update("|");
  hash.update(occurredAt.toISOString());
  return hash.digest("hex");
}

async function getProviderCredentials(companyId: string) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { datajudApiKey: true, juditApiKey: true, defaultDataProvider: true },
  });
  if (!company) return null;
  const decrypt = (encrypted: string | null) => {
    if (!encrypted) return null;
    try {
      return decryptSecret(encrypted);
    } catch (error) {
      console.error("[process-sync] falha ao decifrar credencial da empresa", error);
      return null;
    }
  };
  return {
    defaultProvider: isDataProvider(company.defaultDataProvider)
      ? company.defaultDataProvider
      : "DATAJUD" as DataProvider,
    datajudApiKey: resolveApiKey({ fromCompany: decrypt(company.datajudApiKey) }),
    juditApiKey: decrypt(company.juditApiKey),
  };
}

/** Estado seguro para a UI; nunca retorna a credencial. */
export async function getProviderAvailability(companyId: string): Promise<{
  defaultProvider: DataProvider;
  providers: ProviderAvailability[];
}> {
  const credentials = await getProviderCredentials(companyId);
  if (!credentials) {
    return {
      defaultProvider: "DATAJUD",
      providers: DATA_PROVIDERS.map((provider) => ({
        provider,
        available: false,
        reason: "Escritório não encontrado.",
      })),
    };
  }
  return providerAvailability(
    credentials.defaultProvider,
    !!credentials.datajudApiKey,
    !!credentials.juditApiKey
  );
}

function buildDatajudSync(hit: NonNullable<Awaited<ReturnType<typeof fetchDatajudByCnj>>["hits"][number]>, alias: string, tribunal: string): NormalizedSync {
  const metadata: Record<string, string> = {};
  const add = (label: string, value: string | null | undefined) => {
    if (value) metadata[label] = value;
  };
  add("Classe", hit.classe?.nome);
  add("Assuntos", (hit.assuntos ?? []).map((item) => item?.nome).filter(Boolean).join(" · "));
  add("Órgão julgador", hit.orgaoJulgador?.nome);
  add("Grau", hit.grau);
  add("Formato", hit.formato?.nome);
  add("Sistema", hit.sistema?.nome);
  if (hit.dataAjuizamento && !Number.isNaN(new Date(hit.dataAjuizamento).getTime())) {
    metadata.Ajuizamento = hit.dataAjuizamento;
  }
  const movements = (hit.movimentos ?? [])
    .filter((movement) => movement.dataHora && movement.nome)
    .map((movement) => ({
      code: movement.codigo ?? null,
      externalId: movement.codigo === undefined || movement.codigo === null ? null : String(movement.codigo),
      title: String(movement.nome).slice(0, 500),
      description: null,
      occurredAt: new Date(movement.dataHora!),
      visibleToClient: true,
    }))
    .filter((movement) => !Number.isNaN(movement.occurredAt.getTime()));
  return { found: true, tribunal, tribunalAlias: alias, metadata, movements };
}

async function queryProvider(
  provider: DataProvider,
  number: string,
  credentials: NonNullable<Awaited<ReturnType<typeof getProviderCredentials>>>
): Promise<NormalizedSync> {
  if (provider === "DATAJUD") {
    const cnj = parseCnj(number);
    if (!cnj) throw new Error("Número CNJ inválido ou tribunal não suportado pelo DataJud.");
    if (!credentials.datajudApiKey) {
      throw new Error("Chave da API DataJud não configurada. Configure em Configurações → Provedores de Dados.");
    }
    const result = await fetchDatajudByCnj({ cnj, apiKey: credentials.datajudApiKey, size: 1 });
    const hit = result.hits[0];
    if (!hit) return { found: false, tribunal: cnj.tribunalLabel, tribunalAlias: cnj.alias, metadata: {}, movements: [] };
    return buildDatajudSync(hit, cnj.alias, cnj.tribunalLabel);
  }

  const normalized = normalizeCnj(number);
  if (!normalized) throw new Error("Número CNJ inválido — não é possível consultar a Judit.");
  if (!credentials.juditApiKey) {
    throw new Error("Credencial Judit não configurada. Configure em Configurações → Provedores de Dados.");
  }
  const hit = await fetchJuditByCnj({ formattedCnj: formatCnj(normalized), apiKey: credentials.juditApiKey });
  if (!hit) return { found: false, tribunal: null, metadata: {}, movements: [] };
  return { found: true, tribunal: hit.tribunal, metadata: hit.metadata, movements: hit.movements, attachments: hit.attachments };
}

/**
 * Sincroniza um processo usando o provedor solicitado. Quando não há escolha
 * explícita, usa o provedor padrão do escritório.
 */
export async function runDatajudSyncForProcess(
  processId: string,
  requestedProvider?: DataProvider,
  options?: { cacheOnly?: boolean; requesterUserId?: string },
): Promise<SyncResult> {
  const proc = await prisma.process.findUnique({
    where: { id: processId },
    select: {
      id: true,
      companyId: true,
      number: true,
      clientId: true,
      dataProviderOverride: true,
      juditTrackingId: true,
      client: { select: { processDataProvider: true } },
      lastSyncProvider: true,
      juditRequestId: true,
      juditRequestStartedAt: true,
      juditRequestCnj: true,
      juditRequestRequesterId: true,
      juditTrackingRequesterId: true,
    },
  });
  if (!proc) return { ok: false, newMovements: 0, error: "Processo não encontrado." };

  const credentials = await getProviderCredentials(proc.companyId);
  if (!credentials) return { ok: false, newMovements: 0, error: "Escritório não encontrado." };
  const provider =
    requestedProvider ??
    resolveProcessDataProvider(
      proc.dataProviderOverride,
      proc.client?.processDataProvider,
      credentials.defaultProvider,
      !!proc.juditTrackingId,
      !!proc.clientId
    );

  const recordFailure = async (message: string, unavailable = false) => {
    const now = new Date();
    await prisma.process.update({
      where: { id: proc.id },
      data: {
        lastProviderError: message.slice(0, 400),
        ...(provider === "DATAJUD" ? { lastDatajudError: message.slice(0, 400) } : {}),
      },
    });
    return { ok: false, newMovements: 0, provider, error: message, ...(unavailable ? { unavailable: true } : {}) };
  };

  if (!proc.number) return recordFailure("Número CNJ inválido — não é possível sincronizar este processo.");

  let result: NormalizedSync;
  let completedJuditRequest: { requestId: string; formattedCnj: string } | null = null;
  let requesterUserIdForJudit: string | null = null;
  try {
    if (provider === "JUDIT") {
      const normalized = normalizeCnj(proc.number);
      if (!normalized) {
        throw new Error("Número CNJ inválido — não é possível consultar a Judit.");
      }
      if (!credentials.juditApiKey) {
        throw new Error(
          "Credencial Judit não configurada. Configure em Configurações → Provedores de Dados."
        );
      }

      const now = new Date();
      const formattedCnj = formatCnj(normalized);
      let requester: { userId: string; customerKey: string };
      try {
        requester = await requirePjeRequesterCredential(
          options?.requesterUserId,
          proc.companyId,
        );
      } catch (error) {
        return recordFailure(
          error instanceof Error ? error.message : "Consulta PJe indisponível: solicitante sem credencial válida.",
          true,
        );
      }
      requesterUserIdForJudit = requester.userId;
      const requestAge =
        proc.juditRequestStartedAt
          ? now.getTime() - proc.juditRequestStartedAt.getTime()
          : Number.POSITIVE_INFINITY;
      const reusableRequestId =
        proc.juditRequestId &&
        proc.juditRequestCnj === formattedCnj &&
        requestAge < 24 * 60 * 60 * 1000
          ? proc.juditRequestId
          : null;

      if (reusableRequestId && proc.juditRequestRequesterId !== requester.userId) {
        // B may consult the datalake under B's independently validated context,
        // but must never poll A's credential-backed request or create another
        // paid request while that request is reusable.
        const cached = await fetchJuditByCnj({
          formattedCnj,
          apiKey: credentials.juditApiKey,
        });
        if (!cached) {
          return recordFailure(
            "O cache ainda não possui resultado. A consulta em andamento pertence a outro solicitante e não pode ser retomada com a credencial do usuário logado.",
            true,
          );
        }
        result = buildJuditSync(cached);
      } else if (reusableRequestId) {
        const hot = await pollJuditHotQuery({
          requestId: reusableRequestId,
          apiKey: credentials.juditApiKey,
        });
        if (hot.status === "pending") {
          await prisma.process.update({
            where: { id: proc.id },
            data: {
              lastProviderError: null,
            },
          });
          return {
            ok: true,
            pending: true,
            pendingKind: "query",
            newMovements: 0,
            provider,
          };
        }
        if (hot.status === "failed") {
          await prisma.process.updateMany({
            where: {
              id: proc.id,
              juditRequestId: reusableRequestId,
              juditRequestCnj: formattedCnj,
            },
            data: {
              juditRequestId: null,
              juditRequestStartedAt: null,
              juditRequestCnj: null,
              juditRequestRequesterId: null,
            },
          });
          return recordFailure(hot.error);
        }
        const current = await prisma.process.findUnique({
          where: { id: proc.id },
          select: {
            number: true,
            juditRequestId: true,
            juditRequestCnj: true,
            juditRequestRequesterId: true,
          },
        });
        const currentNormalized = current?.number ? normalizeCnj(current.number) : null;
        if (
          !current ||
          !currentNormalized ||
          formatCnj(currentNormalized) !== formattedCnj ||
          current.juditRequestId !== reusableRequestId ||
          current.juditRequestCnj !== formattedCnj ||
          current.juditRequestRequesterId !== requester.userId
        ) {
          return {
            ok: false,
            newMovements: 0,
            provider,
            error: "O número CNJ ou a consulta Judit mudou durante a sincronização. Tente novamente.",
          };
        }
        completedJuditRequest = {
          requestId: reusableRequestId,
          formattedCnj,
        };
        result = hot.hit
          ? buildJuditSync(hot.hit)
          : { found: false, tribunal: null, metadata: {}, movements: [] };
      } else {
        const cached = options?.cacheOnly || shouldCheckJuditCache(proc.lastSyncProvider, true)
          ? await fetchJuditByCnj({
              formattedCnj,
              apiKey: credentials.juditApiKey,
            })
          : null;
        if (!cached) {
          if (options?.cacheOnly) {
            await prisma.process.update({
              where: { id: proc.id },
              data: { lastProviderError: null },
            });
            return {
              ok: true,
              pending: true,
              pendingKind: "query",
              newMovements: 0,
              provider,
            };
          }
          await getOrStartJuditRequest({
            processId: proc.id,
            formattedCnj,
            apiKey: credentials.juditApiKey,
            requesterUserId: requester.userId,
            customerKey: requester.customerKey,
          });
          return {
            ok: true,
            pending: true,
            pendingKind: "query",
            newMovements: 0,
            provider,
          };
        } else {
          result = buildJuditSync(cached);
        }
      }
    } else {
      result = await queryProvider(provider, proc.number, credentials);
    }
  } catch (error) {
    return recordFailure(error instanceof Error ? error.message : `Erro ao consultar ${provider}.`);
  }

  if (!result.found) {
    const message =
      provider === "DATAJUD"
        ? "Processo não encontrado na base do DataJud para este tribunal."
        : "Processo não encontrado na base da Judit.";
    return recordFailure(message);
  }

  const seenJuditMinutes = new Set<string>();
  const sourceMovements = provider === "JUDIT"
    ? [...result.movements]
        .sort((left, right) => left.occurredAt.getTime() - right.occurredAt.getTime())
        .filter((movement) => {
          const key = juditMovementMinuteKey(movement.title, movement.occurredAt);
          if (seenJuditMinutes.has(key)) return false;
          seenJuditMinutes.add(key);
          return true;
        })
    : result.movements;
  const candidatesByHash = new Map<
    string,
    (typeof result.movements)[number] & { hash: string; legacyHash: string | null }
  >();
  for (const movement of sourceMovements) {
    const hash = externalMovementHash(
      provider,
      provider === "JUDIT" ? null : movement.externalId ?? movement.code,
      movement.title,
      movement.occurredAt
    );
    if (!candidatesByHash.has(hash)) {
      candidatesByHash.set(hash, {
        ...movement,
        hash,
        legacyHash:
          provider === "DATAJUD"
            ? legacyDatajudHash(movement.code, movement.title, movement.occurredAt)
            : movement.externalId || movement.code !== null
              ? externalMovementHash(
                  "JUDIT",
                  movement.externalId ?? movement.code,
                  movement.title,
                  movement.occurredAt
                )
              : null,
      });
    }
  }
  const candidates = [...candidatesByHash.values()];
  const allHashes = candidates.flatMap((candidate) =>
    candidate.legacyHash ? [candidate.hash, candidate.legacyHash] : [candidate.hash]
  );
  const now = new Date();
  const metadata = result.metadata;

  let insertedCount = 0;
  try {
    insertedCount = await prisma.$transaction(async (tx) => {
      // Serializa qualquer importação do mesmo processo. Assim, duas atualizações
      // simultâneas não conseguem conferir a ausência e inserir o mesmo hash.
      await tx.$queryRaw`
        SELECT "id"
        FROM "Process"
        WHERE "id" = ${proc.id}
        FOR UPDATE
      `;

      if (completedJuditRequest) {
        const current = await tx.process.findUnique({
          where: { id: proc.id },
          select: {
            number: true,
            juditRequestId: true,
            juditRequestCnj: true,
          },
        });
        const currentNormalized = current?.number ? normalizeCnj(current.number) : null;
        if (
          !current ||
          !currentNormalized ||
          formatCnj(currentNormalized) !== completedJuditRequest.formattedCnj ||
          current.juditRequestId !== completedJuditRequest.requestId ||
          current.juditRequestCnj !== completedJuditRequest.formattedCnj
        ) {
          throw new Error(
            "O número CNJ ou a consulta Judit mudou antes da importação. Tente novamente."
          );
        }
      }

      if (provider === "JUDIT") {
        const datajudStepsWithDocuments = await tx.processStep.count({
          where: {
            processId: proc.id,
            source: "DATAJUD",
            documents: { some: {} },
          },
        });
        if (datajudStepsWithDocuments > 0) {
          throw new Error(
            "Não foi possível substituir os andamentos do DataJud porque há documentos anexados a eles. Remova ou mova esses documentos antes de atualizar pela Judit."
          );
        }
        await tx.processStep.deleteMany({
          where: {
            processId: proc.id,
            source: "DATAJUD",
          },
        });

        // A mesma regra aplicada aos dados recebidos também corrige automaticamente
        // etapas Judit antigas. Documentos são preservados na ocorrência escolhida.
        const storedJuditSteps = await tx.processStep.findMany({
          where: {
            processId: proc.id,
            source: "JUDIT",
          },
          select: {
            id: true,
            title: true,
            occurredAt: true,
            createdAt: true,
            externalHash: true,
            _count: { select: { documents: true } },
          },
        });
        const movementByStoredHash = new Map<string, (typeof candidates)[number]>();
        for (const candidate of candidates) {
          movementByStoredHash.set(candidate.hash, candidate);
          if (candidate.legacyHash) movementByStoredHash.set(candidate.legacyHash, candidate);
        }
        for (const step of storedJuditSteps) {
          const movement = step.externalHash ? movementByStoredHash.get(step.externalHash) : undefined;
          if (!movement || movement.title === step.title) continue;
          // Atualiza títulos antigos quando a Judit fornece título/subtítulo,
          // reutilizando a mesma etapa e preservando documentos vinculados.
          await tx.processStep.update({
            where: { id: step.id },
            data: { title: movement.title },
          });
          step.title = movement.title;
        }
        const storedByMinute = new Map<string, typeof storedJuditSteps>();
        for (const step of storedJuditSteps) {
          const key = juditMovementMinuteKey(step.title, step.occurredAt);
          const group = storedByMinute.get(key) ?? [];
          group.push(step);
          storedByMinute.set(key, group);
        }
        for (const group of storedByMinute.values()) {
          if (group.length < 2) continue;
          group.sort(
            (left, right) =>
              right._count.documents - left._count.documents ||
              left.occurredAt.getTime() - right.occurredAt.getTime() ||
              left.createdAt.getTime() - right.createdAt.getTime() ||
              left.id.localeCompare(right.id)
          );
          const [keeper, ...duplicates] = group;
          const duplicateIds = duplicates.map((step) => step.id);
          await tx.processStepDocument.updateMany({
            where: { stepId: { in: duplicateIds } },
            data: { stepId: keeper.id },
          });
          await tx.processStep.deleteMany({
            where: {
              processId: proc.id,
              id: { in: duplicateIds },
            },
          });
        }
      }

      const existing = allHashes.length
        ? await tx.processStep.findMany({
            where: { processId: proc.id, externalHash: { in: allHashes } },
            select: {
              id: true,
              externalHash: true,
              createdAt: true,
              _count: { select: { documents: true } },
            },
          })
        : [];

      const existingByHash = new Map<string, typeof existing>();
      for (const step of existing) {
        if (!step.externalHash) continue;
        const group = existingByHash.get(step.externalHash) ?? [];
        group.push(step);
        existingByHash.set(step.externalHash, group);
      }
      for (const group of existingByHash.values()) {
        if (group.length < 2) continue;
        group.sort(
          (left, right) =>
            right._count.documents - left._count.documents ||
            left.createdAt.getTime() - right.createdAt.getTime() ||
            left.id.localeCompare(right.id)
        );
        const [keeper, ...duplicates] = group;
        const duplicateIds = duplicates.map((step) => step.id);
        await tx.processStepDocument.updateMany({
          where: { stepId: { in: duplicateIds } },
          data: { stepId: keeper.id },
        });
        await tx.processStep.deleteMany({
          where: { id: { in: duplicateIds } },
        });
      }

      const existingSet = new Set(existing.map((step) => step.externalHash));
      const toInsert = candidates.filter(
        (candidate) =>
          !existingSet.has(candidate.hash) &&
          (!candidate.legacyHash || !existingSet.has(candidate.legacyHash))
      );

      const created = toInsert.length
        ? await tx.processStep.createMany({
            data: toInsert.map((movement) => ({
              processId: proc.id,
              title: movement.title,
              description: movement.description,
              occurredAt: movement.occurredAt,
              visibleToClient: movement.visibleToClient,
              source: provider,
              externalCode: movement.code,
              externalId: movement.externalId,
              externalHash: movement.hash,
              sortOrder: Math.floor(movement.occurredAt.getTime() / 1000),
            })),
            skipDuplicates: true,
          })
        : { count: 0 };

      await tx.process.update({
        where: { id: proc.id },
        data: {
          ...(result.tribunal ? { tribunal: result.tribunal } : {}),
          ...(result.tribunalAlias ? { tribunalAlias: result.tribunalAlias } : {}),
          lastSyncProvider: provider,
          lastProviderSyncAt: now,
          lastProviderError: null,
          providerMetadata: metadata,
          ...(provider === "DATAJUD"
            ? {
                caseClassDescription: metadata.Classe ?? null,
                pjeAssuntos: metadata.Assuntos ?? null,
                judicialBody: metadata["Órgão julgador"] ?? null,
                courtInstance: metadata.Grau ?? null,
                pjeFormato: metadata.Formato ?? null,
                pjeSistema: metadata.Sistema ?? null,
                filingDate: metadata.Ajuizamento ? new Date(metadata.Ajuizamento) : null,
                lastDatajudSyncAt: now,
                lastDatajudError: null,
              }
            // Judit metadata is a display fallback, never permission to erase
            // populated structured fields or judicial data imported from CSV.
            : {}),
        },
      });
      return created.count;
    });
  } catch (error) {
    return recordFailure(
      error instanceof Error ? error.message : "Falha ao importar o resultado processual."
    );
  }
  if (insertedCount) await notifyMovements(proc.id, insertedCount, provider);
  const pendingAttachments = provider === "JUDIT"
    ? result.attachments?.filter((attachment) =>
        ["pending", "processing", "queued", "running"].includes(attachment.status ?? "")
      ) ?? []
    : [];
  const downloadableAttachments = provider === "JUDIT"
    ? result.attachments?.filter((attachment) => !pendingAttachments.includes(attachment)) ?? []
    : [];
  if (provider === "JUDIT" && downloadableAttachments.length) {
    try {
      await persistJuditAttachments({
        processId: proc.id,
        companyId: proc.companyId,
        requesterUserId: requesterUserIdForJudit!,
        formattedCnj: formatCnj(normalizeCnj(proc.number)!),
        apiKey: credentials.juditApiKey!,
        attachments: downloadableAttachments,
      });
    } catch (error) {
      return recordFailure(
        error instanceof Error ? error.message : "Falha ao importar os anexos retornados pela Judit."
      );
    }
  }
  if (pendingAttachments.length) {
    return {
      ok: true,
      pending: true,
      pendingKind: "attachments",
      pendingAttachments: pendingAttachments.length,
      newMovements: insertedCount,
      provider,
    };
  }
  return { ok: true, newMovements: insertedCount, provider };
}

async function persistJuditAttachments(params: {
  processId: string;
  companyId: string;
  requesterUserId: string;
  formattedCnj: string;
  apiKey: string;
  attachments: NonNullable<NormalizedSync["attachments"]>;
}): Promise<void> {
  const uploadedById = params.requesterUserId;
  const steps = await prisma.processStep.findMany({
    where: { processId: params.processId, source: "JUDIT" },
    select: { id: true, externalId: true, occurredAt: true },
  });
  let failed = 0;
  for (const attachment of params.attachments.slice(0, 1000)) {
    const step =
      (attachment.stepId
        ? steps.find((item) => item.externalId === attachment.stepId)
        : null) ??
      (attachment.occurredAt
        ? steps.reduce<(typeof steps)[number] | null>((closest, candidate) => {
            if (!closest) return candidate;
            const candidateDistance = Math.abs(candidate.occurredAt.getTime() - attachment.occurredAt!.getTime());
            const closestDistance = Math.abs(closest.occurredAt.getTime() - attachment.occurredAt!.getTime());
            return candidateDistance < closestDistance ? candidate : closest;
          }, null)
        : null);
    if (!step) continue;
    const exists = await prisma.processStepDocument.findUnique({
      where: { stepId_provider_externalId: { stepId: step.id, provider: "JUDIT", externalId: attachment.id } },
      select: { id: true },
    });
    if (exists) continue;
    try {
      const downloaded = await downloadJuditAttachment({
        formattedCnj: params.formattedCnj,
        instance: attachment.instance ?? 1,
        attachmentId: attachment.id,
        apiKey: params.apiKey,
      });
      const safeName = attachment.name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 255) || `Anexo-${attachment.id}`;
      const stored = await uploadObjectBuffer(downloaded.buffer, downloaded.mimeType || attachment.mimeType);
      await prisma.processStepDocument.create({
        data: {
          stepId: step.id, name: safeName, objectKey: stored.objectKey, fileUrl: stored.fileUrl,
          mimeType: downloaded.mimeType || attachment.mimeType, size: downloaded.buffer.byteLength,
          uploadedById, provider: "JUDIT", externalId: attachment.id,
        },
      }).catch((error: unknown) => {
        if (!(error instanceof Error) || !error.message.includes("Unique constraint")) throw error;
      });
    } catch (error) {
      failed += 1;
      console.error("[process-sync] falha ao importar anexo Judit", error instanceof Error ? error.message : "erro");
    }
  }
  if (failed > 0) {
    throw new Error(
      `${failed} anexo(s) retornado(s) pela Judit não puderam ser baixados. Tente sincronizar novamente.`
    );
  }
}

async function notifyMovements(processId: string, count: number, provider: DataProvider): Promise<void> {
  try {
    const proc = await prisma.process.findUnique({
      where: { id: processId },
      select: { id: true, companyId: true, number: true, title: true, tribunal: true, clientId: true, assignees: { select: { userId: true } } },
    });
    if (!proc) return;
    const recipients = new Set<string>(proc.assignees.map((assignee) => assignee.userId));
    if (proc.clientId) recipients.add(proc.clientId);
    if (!recipients.size) return;
    const sourceLabel = provider === "DATAJUD" ? "DataJud" : "Judit";
    const refLabel = proc.number ?? proc.title;
    const title = `Nova movimentação no processo ${refLabel}`;
    const message = count === 1
      ? `Foi registrada 1 nova movimentação via ${sourceLabel}.`
      : `Foram registradas ${count} novas movimentações via ${sourceLabel}.`;
    const link = `/dashboard/processos/${proc.id}`;
    await prisma.notification.createMany({
      data: [...recipients].map((userId) => ({ userId, type: "PJE_MOVEMENT", title, message, link })),
      skipDuplicates: true,
    }).catch((error) => console.error("[process-sync] notifications failed", error));
    const emailRecipients = await prisma.user.findMany({
      where: { id: { in: [...recipients] }, email: { not: null } },
      select: { id: true, email: true },
    });
    const tribunalSuffix = proc.tribunal ? ` (${proc.tribunal})` : "";
    const html = `<p>Olá!</p><p>${message}</p><p>Processo: <strong>${refLabel}</strong>${tribunalSuffix}.</p><p>Acesse o portal do escritório para ver os detalhes.</p>`;
    await Promise.all(emailRecipients.map(async (user) => {
      if (!user.email) return;
      try {
        await sendCompanyEmail({ companyId: proc.companyId, to: user.email, subject: title, html, text: `${message} Processo ${refLabel}${tribunalSuffix}.` });
      } catch (error) {
        console.error(`[process-sync] e-mail para ${user.id} falhou`, error);
      }
    }));
  } catch (error) {
    console.error("[process-sync] notifyMovements falhou", error);
  }
}
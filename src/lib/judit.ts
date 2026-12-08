/**
 * Adaptador da consulta síncrona Judit por número CNJ.
 *
 * A API retorna a fotografia disponível no datalake e, com `on_demand`,
 * atualiza o tribunal quando o cache estiver ausente ou tiver mais de um dia.
 */

export type JuditStep = {
  code: number | null;
  externalId: string | null;
  title: string;
  description: string | null;
  occurredAt: Date;
  visibleToClient: boolean;
};

export type JuditAttachment = {
  id: string;
  name: string;
  mimeType: string;
  extension: string | null;
  stepId: string | null;
  instance: number | null;
  occurredAt: Date | null;
  status?: string;
};

export type JuditHit = {
  tribunal: string | null;
  metadata: Record<string, string>;
  movements: JuditStep[];
  attachments: JuditAttachment[];
};

export type JuditHotQueryResult =
  | { status: "pending" }
  | { status: "completed"; hit: JuditHit | null }
  | { status: "failed"; error: string };

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
}

function asString(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number") return String(value);
  return null;
}

function collectNames(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (!Array.isArray(value)) return null;
  const names = value
    .map((item) => {
      if (typeof item === "string") return item.trim();
      const record = asRecord(item);
      return record ? asString(record.name) ?? asString(record.description) : null;
    })
    .filter((name): name is string => !!name);
  return names.length ? names.join(" · ") : null;
}

function firstText(record: JsonRecord, keys: string[]): string | null {
  for (const key of keys) {
    const text = asString(record[key]);
    if (text) return text;
  }
  return null;
}

function parseDate(record: JsonRecord): Date | null {
  const raw = firstText(record, [
    "step_date",
    "occurred_at",
    "occurredAt",
    "date_time",
    "dateTime",
    "date",
    "created_at",
    "createdAt",
  ]);
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseStep(value: unknown): JuditStep | null {
  const step = asRecord(value);
  if (!step) return null;
  const occurredAt = parseDate(step);
  const title =
    firstText(step, ["title", "titulo", "título"]) ??
    firstText(step, ["subtitle", "sub_title", "subtitulo", "subtítulo"]) ??
    firstText(step, ["step_type", "name"]);
  if (!occurredAt || !title) return null;
  const rawCode = step.code ?? step.id ?? step.external_id;
  const externalId = asString(rawCode);
  const numericCode =
    typeof rawCode === "number"
      ? rawCode
      : typeof rawCode === "string" && /^\d+$/.test(rawCode)
      ? Number(rawCode)
      : null;
  return {
    code: numericCode,
    externalId: externalId ?? asString(step.step_id),
    title: title.slice(0, 500),
    description: null,
    occurredAt,
    visibleToClient: step.private !== true,
  };
}

function parseAttachment(value: unknown): JuditAttachment | null {
  const item = asRecord(value);
  if (!item) return null;
  const id = firstText(item, ["attachment_id", "attachmentId", "id", "external_id"]);
  if (!id) return null;
  const extension = firstText(item, ["extension", "file_extension", "format"]);
  const name = firstText(item, ["attachment_name", "name", "file_name", "filename", "title"]) ?? `Anexo ${id}`;
  const mimeType = firstText(item, ["mime_type", "mimeType", "content_type", "type"]) ??
    (extension ? `application/${extension.replace(/^\./, "")}` : "application/octet-stream");
  const rawInstance = item.instance ?? item.lawsuit_instance;
  const instance = typeof rawInstance === "number" ? rawInstance : Number(rawInstance);
  const rawDate = firstText(item, ["attachment_date", "document_date", "created_at", "date"]);
  const occurredAt = rawDate ? new Date(rawDate) : null;
  const status = firstText(item, ["status"]);
  return {
    id,
    name: name.slice(0, 255),
    mimeType: mimeType.slice(0, 120),
    extension,
    stepId: firstText(item, ["step_id", "stepId", "movement_id", "movementId"]),
    instance: Number.isFinite(instance) ? instance : null,
    occurredAt: occurredAt && !Number.isNaN(occurredAt.getTime()) ? occurredAt : null,
    ...(status ? { status: status.toLowerCase() } : {}),
  };
}

export function normalizeJuditLawsuit(responseData: JsonRecord, steps: unknown, attachments?: unknown): JuditHit {
  const metadata: Record<string, string> = {};
  const add = (label: string, value: string | null) => {
    if (value) metadata[label] = value;
  };
  add("Classe", collectNames(responseData.classifications));
  add("Assuntos", collectNames(responseData.subjects));
  add("Órgão julgador", collectNames(responseData.courts));
  add("Comarca / vara", firstText(responseData, ["county", "court", "court_name"]));
  add("Área", firstText(responseData, ["area", "area_description"]));
  add("Distribuição", firstText(responseData, ["distribution_date", "distributionDate"]));
  add("Grau", firstText(responseData, ["instance", "degree"]));
  add("Tribunal", firstText(responseData, ["tribunal_acronym", "tribunal_name"]));
  add("Estado", firstText(responseData, ["state"]));
  add("Cidade", firstText(responseData, ["city"]));
  add("Juiz", firstText(responseData, ["judge"]));
  add("Fase", firstText(responseData, ["phase"]));
  add("Situação", firstText(responseData, ["situation", "status"]));

  const movements = Array.isArray(steps)
    ? steps.map(parseStep).filter((step): step is JuditStep => !!step)
    : [];
  const attachmentValues = [
    ...(Array.isArray(responseData.attachments) ? responseData.attachments : []),
    ...(Array.isArray(attachments) ? attachments : []),
  ];
  const attachmentMap = new Map<string, JuditAttachment>();
  for (const value of attachmentValues) {
    const attachment = parseAttachment(value);
    if (attachment) attachmentMap.set(`${attachment.id}:${attachment.stepId ?? ""}`, attachment);
  }
  return {
    tribunal: firstText(responseData, ["tribunal_acronym", "tribunal_name"]),
    metadata,
    movements,
    attachments: [...attachmentMap.values()],
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("timeout")), timeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error("Judit não respondeu no tempo esperado. Tente novamente mais tarde.");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function assertSuccessful(response: Response): Promise<void> {
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        "Chave de acesso à Judit inválida ou sem permissão. Atualize a credencial em Configurações → Provedores de Dados."
      );
    }
    if (response.status === 429) {
      throw new Error("Limite de requisições da Judit atingido. A próxima sincronização será reagendada automaticamente.");
    }
    if (response.status >= 500) {
      throw new Error(`Judit está indisponível agora (HTTP ${response.status}). Tente novamente em alguns minutos.`);
    }
    throw new Error(`Judit retornou HTTP ${response.status}: ${text.slice(0, 200)}`);
  }
}

/** Consulta rápida ao datalake da Judit. Não inicia captura no tribunal. */
export async function fetchJuditByCnj(params: {
  formattedCnj: string;
  apiKey: string;
  timeoutMs?: number;
}): Promise<JuditHit | null> {
  const { formattedCnj, apiKey, timeoutMs = 20_000 } = params;
  const response = await fetchWithTimeout(
    `https://lawsuits.production.judit.io/lawsuits/${encodeURIComponent(formattedCnj)}`,
    {
      method: "GET",
      headers: { "api-key": apiKey, "Content-Type": "application/json" },
    },
    timeoutMs
  );
  if (response.status === 404) return null;
  await assertSuccessful(response);

  const payload = asRecord(await response.json());
  const responseData = payload ? asRecord(payload.response_data) : null;
  if (!payload || !responseData) return null;
  return normalizeJuditLawsuit(responseData, payload.steps, payload.attachments);
}

export async function downloadJuditAttachment(params: {
  formattedCnj: string;
  instance: number;
  attachmentId: string;
  apiKey: string;
  timeoutMs?: number;
}): Promise<{ buffer: Buffer; mimeType: string }> {
  const response = await fetchWithTimeout(
    `https://lawsuits.production.judit.io/lawsuits/${encodeURIComponent(params.formattedCnj)}/${params.instance}/attachments/${encodeURIComponent(params.attachmentId)}`,
    { method: "GET", headers: { "api-key": params.apiKey } },
    params.timeoutMs ?? 30_000,
  );
  await assertSuccessful(response);
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > 25 * 1024 * 1024) throw new Error("Anexo Judit excede o limite de 25 MB.");
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.byteLength > 25 * 1024 * 1024) throw new Error("Anexo Judit excede o limite de 25 MB.");
  return { buffer, mimeType: response.headers.get("content-type")?.split(";")[0] || "application/octet-stream" };
}

/** Inicia uma consulta quente diretamente no tribunal. */
export async function startJuditHotQuery(params: {
  formattedCnj: string;
  apiKey: string;
  customerKey: string;
  timeoutMs?: number;
}): Promise<string> {
  const { formattedCnj, apiKey, customerKey, timeoutMs = 20_000 } = params;
  const response = await fetchWithTimeout(
    "https://requests.production.judit.io/requests/",
    {
      method: "POST",
      headers: { "api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        search: {
          search_type: "lawsuit_cnj",
          search_key: formattedCnj,
          search_params: {
            credential: { customer_key: customerKey },
          },
        },
        with_attachments: true,
      }),
    },
    timeoutMs
  );
  await assertSuccessful(response);

  const payload = asRecord(await response.json());
  const requestId = payload ? asString(payload.request_id) : null;
  if (!requestId) {
    throw new Error("A Judit iniciou a consulta, mas não retornou o identificador da requisição.");
  }
  return requestId;
}

export async function saveJuditVaultCredential(params: {
  apiKey: string;
  customerKey: string;
  username: string;
  password: string;
  timeoutMs?: number;
}): Promise<void> {
  const { apiKey, customerKey, username, password, timeoutMs = 20_000 } = params;
  const response = await fetchWithTimeout(
    "https://crawler.production.judit.io/credentials",
    {
      method: "POST",
      headers: { "api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        system_name: "*",
        customer_key: customerKey,
        username,
        password,
      }),
    },
    timeoutMs
  );
  if (!response.ok) {
    throw new Error("O Cofre Judit recusou a credencial. Confira o login e a senha.");
  }
}

export async function deleteJuditVaultCredential(params: {
  apiKey: string;
  customerKey: string;
  timeoutMs?: number;
}): Promise<void> {
  const { apiKey, customerKey, timeoutMs = 20_000 } = params;
  const response = await fetchWithTimeout(
    "https://crawler.production.judit.io/credentials",
    {
      method: "DELETE",
      headers: { "api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        system_name: "*",
        customer_key: customerKey,
      }),
    },
    timeoutMs
  );
  if (response.status === 404) return;
  if (!response.ok) {
    throw new Error("Não foi possível remover a credencial do Cofre Judit.");
  }
}

/** Consulta uma vez o estado da busca quente; o chamador controla o polling. */
export async function pollJuditHotQuery(params: {
  requestId: string;
  apiKey: string;
  timeoutMs?: number;
}): Promise<JuditHotQueryResult> {
  const { requestId, apiKey, timeoutMs = 20_000 } = params;
  const headers = { "api-key": apiKey, "Content-Type": "application/json" };
  const statusResponse = await fetchWithTimeout(
    `https://requests.production.judit.io/requests/${encodeURIComponent(requestId)}`,
    { method: "GET", headers },
    timeoutMs
  );
  await assertSuccessful(statusResponse);

  const statusPayload = asRecord(await statusResponse.json());
  const status = statusPayload ? asString(statusPayload.status)?.toLowerCase() : null;
  if (!status) {
    return { status: "failed", error: "A Judit não informou o estado da consulta quente." };
  }
  if (status !== "completed") {
    if (["pending", "processing", "queued", "running"].includes(status)) {
      return { status: "pending" };
    }
    if (["failed", "error", "cancelled", "canceled"].includes(status)) {
      return { status: "failed", error: `A consulta quente da Judit terminou com estado ${status}.` };
    }
    return {
      status: "failed",
      error: `A Judit retornou um estado desconhecido para a consulta quente: ${status}.`,
    };
  }

  const responsesUrl = new URL("https://requests.production.judit.io/responses");
  responsesUrl.searchParams.set("request_id", requestId);
  responsesUrl.searchParams.set("page_size", "100");
  const resultResponse = await fetchWithTimeout(
    responsesUrl.toString(),
    { method: "GET", headers },
    timeoutMs
  );
  await assertSuccessful(resultResponse);

  const resultPayload = asRecord(await resultResponse.json());
  const entries = Array.isArray(resultPayload?.page_data)
    ? resultPayload.page_data.map(asRecord).filter((entry): entry is JsonRecord => !!entry)
    : [];
  const lawsuits = entries.filter((entry) => asString(entry.response_type) === "lawsuit");
  const selectedFresh = lawsuits.find((entry) => entry.cached_response === false) ?? null;
  const applicationError = entries.find(
    (entry) => asString(entry.response_type) === "application_error"
  );
  const selected = selectedFresh ?? (applicationError ? null : lawsuits.at(-1) ?? null);
  if (selected) {
    const responseData = asRecord(selected.response_data);
    if (responseData) {
      return {
        status: "completed",
          hit: normalizeJuditLawsuit(responseData, responseData.steps, selected.attachments),
      };
    }
  }

  if (applicationError) {
    const errorData = asRecord(applicationError.response_data);
    const code = errorData ? asString(errorData.code) : null;
    if (code === "LAWSUIT_NOT_FOUND") return { status: "completed", hit: null };
    const message = errorData ? asString(errorData.message) : null;
    return {
      status: "failed",
      error: message ?? "A consulta quente da Judit terminou sem dados processuais.",
    };
  }

  return {
    status: "failed",
    error: "A consulta quente da Judit foi concluída sem uma resposta processual.",
  };
}
/**
 * Cliente da API Pública DataJud (CNJ).
 *
 * - Autenticação via header `Authorization: APIKey <chave>`
 * - Endpoint Elasticsearch: `https://api-publica.datajud.cnj.jus.br/api_publica_<alias>/_search`
 * - Cada tribunal possui um *alias* próprio. O alias é deduzido do
 *   número CNJ (campos J + TR) por `aliasFromCnj`.
 *
 * A chave pública atual do CNJ é gratuita e divulgada na wiki oficial:
 * https://datajud-wiki.cnj.jus.br/api-publica/acesso. Quando o
 * escritório não cadastrar a sua, usamos `DATAJUD_API_KEY_DEFAULT`.
 */

export type CnjParts = {
  /** Número canônico, somente dígitos (20). */
  numeroCnj: string;
  /** Número formatado NNNNNNN-DD.AAAA.J.TR.OOOO. */
  formatted: string;
  /** Sequencial (7). */
  sequencial: string;
  /** Dígito verificador (2). */
  digito: string;
  /** Ano (4). */
  ano: string;
  /** Segmento do Judiciário (1). */
  segmento: string;
  /** Tribunal (2). */
  tribunal: string;
  /** Origem / unidade (4). */
  origem: string;
  /** Alias DataJud — ex: "tjsp", "trf3", "trt2", "stf". */
  alias: string;
  /** Nome amigável do tribunal — ex: "TJSP". */
  tribunalLabel: string;
};

/* ─────────── Mapas de aliases ─────────── */

// J=8 (Justiça Estadual): TR → UF do TJ. Notar tjdft (DF) e tjmsp/tjm... excluídos.
const TJ_BY_TR: Record<string, string> = {
  "01": "ac", "02": "al", "03": "ap", "04": "am", "05": "ba",
  "06": "ce", "07": "dft", "08": "es", "09": "go", "10": "ma",
  "11": "mt", "12": "ms", "13": "mg", "14": "pa", "15": "pb",
  "16": "pr", "17": "pe", "18": "pi", "19": "rj", "20": "rn",
  "21": "ro", "22": "rr", "23": "rs", "24": "sc", "25": "se",
  "26": "sp", "27": "to",
};

// J=6 (Justiça Eleitoral): TR → UF do TRE. TR=00 = TSE.
const TRE_BY_TR: Record<string, string> = {
  "01": "ac", "02": "al", "03": "ap", "04": "am", "05": "ba",
  "06": "ce", "07": "df", "08": "es", "09": "go", "10": "ma",
  "11": "mt", "12": "ms", "13": "mg", "14": "pa", "15": "pb",
  "16": "pr", "17": "pe", "18": "pi", "19": "rj", "20": "rn",
  "21": "ro", "22": "rr", "23": "rs", "24": "sc", "25": "se",
  "26": "sp", "27": "to",
};

/** Resolve alias DataJud a partir do segmento (J) e tribunal (TR) do número CNJ. */
function resolveAlias(segmento: string, tribunal: string): { alias: string; label: string } | null {
  switch (segmento) {
    case "1":
      // STF
      return { alias: "stf", label: "STF" };
    case "3":
      // STJ
      return { alias: "stj", label: "STJ" };
    case "4": {
      // Justiça Federal — TRF1..TRF6
      const n = Number(tribunal);
      if (n >= 1 && n <= 6) return { alias: `trf${n}`, label: `TRF${n}` };
      return null;
    }
    case "5": {
      // Justiça do Trabalho — TST (TR=00) ou TRT1..TRT24
      if (tribunal === "00" || tribunal === "90") return { alias: "tst", label: "TST" };
      const n = Number(tribunal);
      if (n >= 1 && n <= 24) return { alias: `trt${n}`, label: `TRT${n}` };
      return null;
    }
    case "6": {
      // Justiça Eleitoral — TSE ou TREs
      if (tribunal === "00" || tribunal === "90") return { alias: "tse", label: "TSE" };
      const uf = TRE_BY_TR[tribunal];
      if (!uf) return null;
      return { alias: `tre_${uf}`, label: `TRE-${uf.toUpperCase()}` };
    }
    case "7":
      // STM
      return { alias: "stm", label: "STM" };
    case "8": {
      // Justiça Estadual — TJ por UF
      const uf = TJ_BY_TR[tribunal];
      if (!uf) return null;
      const alias = uf === "dft" ? "tjdft" : `tj${uf}`;
      const label = uf === "dft" ? "TJDFT" : `TJ${uf.toUpperCase()}`;
      return { alias, label };
    }
    case "9": {
      // Justiça Militar Estadual — TJM-SP (TR=26), TJM-MG (13), TJM-RS (23)
      if (tribunal === "26") return { alias: "tjmsp", label: "TJM-SP" };
      if (tribunal === "13") return { alias: "tjmmg", label: "TJM-MG" };
      if (tribunal === "23") return { alias: "tjmrs", label: "TJM-RS" };
      return null;
    }
    default:
      return null;
  }
}

/* ─────────── Parser CNJ ─────────── */

/** Aceita número CNJ formatado ou não — retorna 20 dígitos. */
export function normalizeCnj(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  return digits.length === 20 ? digits : null;
}

/**
 * Faz parse e validação básica do número CNJ. Retorna `null` se inválido
 * ou se o tribunal não estiver mapeado para um alias conhecido.
 *
 * Estrutura: NNNNNNN-DD.AAAA.J.TR.OOOO
 *   - NNNNNNN (7) sequencial
 *   - DD       (2) dígito verificador
 *   - AAAA     (4) ano
 *   - J        (1) segmento do judiciário
 *   - TR       (2) tribunal
 *   - OOOO     (4) origem / unidade
 */
export function parseCnj(input: string): CnjParts | null {
  const digits = normalizeCnj(input);
  if (!digits) return null;
  const sequencial = digits.slice(0, 7);
  const digito = digits.slice(7, 9);
  const ano = digits.slice(9, 13);
  const segmento = digits.slice(13, 14);
  const tribunal = digits.slice(14, 16);
  const origem = digits.slice(16, 20);

  // Validação do dígito verificador (Resolução CNJ 65/2008, art. 4º):
  //   N = NNNNNNN + AAAA + J + TR + OOOO + "00"   (concatena "00" no fim)
  //   DV = 98 - (N mod 97)
  const N = `${sequencial}${ano}${segmento}${tribunal}${origem}00`;
  const calcDV = (BigInt(98) - (BigInt(N) % BigInt(97)))
    .toString()
    .padStart(2, "0");
  if (calcDV !== digito) return null;

  const resolved = resolveAlias(segmento, tribunal);
  if (!resolved) return null;

  const formatted = `${sequencial}-${digito}.${ano}.${segmento}.${tribunal}.${origem}`;
  return {
    numeroCnj: digits,
    formatted,
    sequencial,
    digito,
    ano,
    segmento,
    tribunal,
    origem,
    alias: resolved.alias,
    tribunalLabel: resolved.label,
  };
}

export function formatCnj(digits: string): string {
  if (digits.length !== 20) return digits;
  return `${digits.slice(0, 7)}-${digits.slice(7, 9)}.${digits.slice(9, 13)}.${digits.slice(13, 14)}.${digits.slice(14, 16)}.${digits.slice(16, 20)}`;
}

/* ─────────── Cliente HTTP ─────────── */

export type DatajudHit = {
  numeroProcesso: string;
  classe?: { codigo?: number; nome?: string };
  sistema?: { codigo?: number; nome?: string };
  formato?: { codigo?: number; nome?: string };
  tribunal?: string;
  dataAjuizamento?: string;
  grau?: string;
  nivelSigilo?: number;
  orgaoJulgador?: { codigo?: number; nome?: string };
  assuntos?: { codigo?: number; nome?: string }[];
  movimentos?: {
    codigo?: number;
    nome?: string;
    dataHora?: string;
  }[];
};

export type DatajudResult = {
  hits: DatajudHit[];
  total: number;
};

const BASE = "https://api-publica.datajud.cnj.jus.br";

function buildAuthHeader(apiKey: string): string {
  // Aceita tanto "APIKey xxx" quanto somente "xxx" (escritório pode salvar
  // de qualquer forma — normalizamos aqui).
  const trimmed = apiKey.trim();
  if (/^APIKey\s+/i.test(trimmed)) return trimmed.replace(/^APIKey\s+/i, "APIKey ");
  return `APIKey ${trimmed}`;
}

/**
 * Consulta o DataJud por número CNJ. Retorna até `size` hits (default 5)
 * ordenados pelo próprio Elasticsearch (mais relevantes primeiro).
 */
export async function fetchDatajudByCnj(params: {
  cnj: CnjParts;
  apiKey: string;
  size?: number;
  /** Timeout em ms (default 15s). Aborta a requisição via AbortController. */
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<DatajudResult> {
  const { cnj, apiKey, size = 10, timeoutMs = 15_000, signal } = params;
  const url = `${BASE}/api_publica_${cnj.alias}/_search`;
  const body = {
    size,
    query: { match: { numeroProcesso: cnj.numeroCnj } },
  };

  // Encadeia o signal externo (se houver) com nosso timeout interno, para
  // garantir que a requisição não fique pendurada indefinidamente.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new Error("timeout")), timeoutMs);
  const onAbort = () => ctrl.abort(signal?.reason);
  if (signal) {
    if (signal.aborted) ctrl.abort(signal.reason);
    else signal.addEventListener("abort", onAbort, { once: true });
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: buildAuthHeader(apiKey),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof Error && (err.name === "AbortError" || ctrl.signal.aborted)) {
      throw new Error(
        `DataJud não respondeu em ${Math.round(timeoutMs / 1000)}s (${cnj.alias}).`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", onAbort);
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    // Mapeia falhas previsíveis para mensagens em português estáveis.
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        "Chave de acesso ao DataJud inválida ou sem permissão. Atualize a chave em Configurações → Integração PJe."
      );
    }
    if (res.status === 404) {
      throw new Error(
        `Tribunal "${cnj.alias}" não disponível na API Pública do DataJud no momento.`
      );
    }
    if (res.status === 429) {
      throw new Error(
        "Limite de requisições do DataJud atingido. A próxima sincronização será reagendada automaticamente."
      );
    }
    if (res.status >= 500) {
      throw new Error(
        `DataJud está indisponível agora (HTTP ${res.status}). Tente novamente em alguns minutos.`
      );
    }
    throw new Error(
      `DataJud retornou HTTP ${res.status} (${cnj.alias}): ${text.slice(0, 200)}`
    );
  }

  const json = (await res.json()) as {
    hits?: { total?: { value?: number }; hits?: { _source?: DatajudHit }[] };
  };

  const rawHits = json.hits?.hits ?? [];
  const hits = rawHits
    .map((h) => h._source)
    .filter((s): s is DatajudHit => !!s);
  return {
    total: json.hits?.total?.value ?? hits.length,
    hits,
  };
}

/**
 * Resolve a chave da API a usar: a do escritório (decifrada) tem
 * precedência sobre a default do servidor.
 */
export function resolveApiKey(opts: { fromCompany?: string | null }): string | null {
  if (opts.fromCompany) return opts.fromCompany;
  return process.env.DATAJUD_API_KEY_DEFAULT ?? null;
}

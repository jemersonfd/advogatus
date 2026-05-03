/**
 * MNI — Modelo Nacional de Interoperabilidade do Poder Judiciário (CNJ).
 *
 * Este módulo concentra os metadados estáticos e helpers usados pela UI
 * e pelos server actions. A camada SOAP (cliente WSDL real) será
 * adicionada na Fase 2; por ora, qualquer operação que dependa do
 * tribunal é registrada como `MniOperation` com `status=QUEUED` e uma
 * mensagem amigável explicando que o handshake ainda está em homologação.
 *
 * Referências:
 *   - Resolução CNJ 185/2013 (institui o MNI)
 *   - Versão atual do MNI: 2.2.2
 *   - Endpoints WSDL variam por tribunal — em geral
 *     `https://<host-pje>/pje/intercomunicacao?wsdl`.
 */

export const MNI_VERSION = "2.2.2";

export type MniAuthType = "CERT_A1" | "USER_PASS";

export const MNI_AUTH_LABELS: Record<MniAuthType, string> = {
  CERT_A1: "Certificado ICP-Brasil (A1 / .pfx)",
  USER_PASS: "Login PJe (usuário e senha)",
};

export type MniOperationType =
  | "CONSULT_FULL"
  | "PETITION"
  | "ATTACH"
  | "FETCH_INTIMATIONS"
  | "ACK_INTIMATION";

export const MNI_OPERATION_LABELS: Record<MniOperationType, string> = {
  CONSULT_FULL: "Consulta processual completa",
  PETITION: "Petição eletrônica",
  ATTACH: "Juntada de documento",
  FETCH_INTIMATIONS: "Coleta de intimações",
  ACK_INTIMATION: "Ciência de intimação",
};

export type MniOperationStatus = "QUEUED" | "RUNNING" | "SUCCESS" | "FAILED";

export const MNI_STATUS_LABELS: Record<MniOperationStatus, string> = {
  QUEUED: "Enfileirada",
  RUNNING: "Em execução",
  SUCCESS: "Concluída",
  FAILED: "Falhou",
};

export const MNI_STATUS_COLORS: Record<MniOperationStatus, string> = {
  QUEUED: "bg-amber-50 text-amber-700",
  RUNNING: "bg-indigo-50 text-indigo-700",
  SUCCESS: "bg-emerald-50 text-emerald-700",
  FAILED: "bg-rose-50 text-rose-700",
};

/**
 * Sugestões de endpoint padrão por alias de tribunal. Apenas hint para
 * a UI — o escritório pode sobrescrever no cadastro da credencial.
 * A lista será expandida conforme habilitarmos novos tribunais na Fase 2.
 */
export const DEFAULT_MNI_ENDPOINT: Record<string, string> = {
  tjsp: "https://pje.tjsp.jus.br/pje/intercomunicacao?wsdl",
  tjrj: "https://pje.tjrj.jus.br/pje/intercomunicacao?wsdl",
  tjmg: "https://pje.tjmg.jus.br/pje/intercomunicacao?wsdl",
  tjpr: "https://pje.tjpr.jus.br/pje/intercomunicacao?wsdl",
  tjrs: "https://pje.tjrs.jus.br/pje/intercomunicacao?wsdl",
  tjba: "https://pje.tjba.jus.br/pje/intercomunicacao?wsdl",
  tjdft: "https://pje.tjdft.jus.br/pje/intercomunicacao?wsdl",
  trf1: "https://pje.trf1.jus.br/pje/intercomunicacao?wsdl",
  trf2: "https://pje.trf2.jus.br/pje/intercomunicacao?wsdl",
  trf3: "https://pje.trf3.jus.br/pje/intercomunicacao?wsdl",
  trf4: "https://pje.trf4.jus.br/pje/intercomunicacao?wsdl",
  trf5: "https://pje.trf5.jus.br/pje/intercomunicacao?wsdl",
  trf6: "https://pje.trf6.jus.br/pje/intercomunicacao?wsdl",
  tst: "https://pje.tst.jus.br/pje/intercomunicacao?wsdl",
};

/**
 * Lista curada de tribunais elegíveis para cadastro de credencial MNI.
 * (alias, label) — espelha o subconjunto suportado pelo DataJud com
 * endpoints PJe MNI publicamente conhecidos.
 */
export const MNI_TRIBUNAIS: { alias: string; label: string; segmento: string }[] = [
  // Justiça Federal
  { alias: "trf1", label: "TRF1 — 1ª Região", segmento: "Justiça Federal" },
  { alias: "trf2", label: "TRF2 — 2ª Região", segmento: "Justiça Federal" },
  { alias: "trf3", label: "TRF3 — 3ª Região", segmento: "Justiça Federal" },
  { alias: "trf4", label: "TRF4 — 4ª Região", segmento: "Justiça Federal" },
  { alias: "trf5", label: "TRF5 — 5ª Região", segmento: "Justiça Federal" },
  { alias: "trf6", label: "TRF6 — 6ª Região", segmento: "Justiça Federal" },
  // Trabalhista
  { alias: "tst", label: "TST", segmento: "Justiça do Trabalho" },
  { alias: "trt1", label: "TRT1 — RJ", segmento: "Justiça do Trabalho" },
  { alias: "trt2", label: "TRT2 — SP (Capital + Grande SP)", segmento: "Justiça do Trabalho" },
  { alias: "trt3", label: "TRT3 — MG", segmento: "Justiça do Trabalho" },
  { alias: "trt4", label: "TRT4 — RS", segmento: "Justiça do Trabalho" },
  { alias: "trt5", label: "TRT5 — BA", segmento: "Justiça do Trabalho" },
  { alias: "trt15", label: "TRT15 — Campinas/SP interior", segmento: "Justiça do Trabalho" },
  // Estaduais (mais usados)
  { alias: "tjsp", label: "TJSP — São Paulo", segmento: "Justiça Estadual" },
  { alias: "tjrj", label: "TJRJ — Rio de Janeiro", segmento: "Justiça Estadual" },
  { alias: "tjmg", label: "TJMG — Minas Gerais", segmento: "Justiça Estadual" },
  { alias: "tjpr", label: "TJPR — Paraná", segmento: "Justiça Estadual" },
  { alias: "tjrs", label: "TJRS — Rio Grande do Sul", segmento: "Justiça Estadual" },
  { alias: "tjsc", label: "TJSC — Santa Catarina", segmento: "Justiça Estadual" },
  { alias: "tjba", label: "TJBA — Bahia", segmento: "Justiça Estadual" },
  { alias: "tjpe", label: "TJPE — Pernambuco", segmento: "Justiça Estadual" },
  { alias: "tjdft", label: "TJDFT — Distrito Federal", segmento: "Justiça Estadual" },
  { alias: "tjgo", label: "TJGO — Goiás", segmento: "Justiça Estadual" },
  { alias: "tjce", label: "TJCE — Ceará", segmento: "Justiça Estadual" },
  { alias: "tjes", label: "TJES — Espírito Santo", segmento: "Justiça Estadual" },
];

/** Mensagem padrão exibida quando uma operação MNI ainda não pode ser
 *  executada (handshake SOAP em homologação ou tribunal sem credencial). */
export const MNI_PENDING_MESSAGE =
  "Operação registrada e enfileirada. A execução automática via MNI será habilitada assim que a homologação SOAP do tribunal for concluída para o seu escritório.";

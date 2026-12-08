export type InferredProcessPhase = "CONHECIMENTO" | "INSTRUCAO" | "CUMPRIMENTO" | "EXECUCAO";
type PhaseSource = {
  phase?: string | null;
  caseClassDescription?: string | null;
  providerMetadata?: unknown;
  lastMovementText?: string | null;
  lastMovementAt?: Date | null;
  steps: { title: string; description?: string | null; occurredAt: Date }[];
};

const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function classPhase(value: string): InferredProcessPhase | null {
  if (/^(cumprimento (?:provisorio |definitivo )?(?:de )?sentenca|execucao provisoria de sentenca)\b/.test(value)) return "CUMPRIMENTO";
  if (/^execucao(?: |$)/.test(value)) return "EXECUCAO";
  if (/^(procedimento (?:comum|sumario|sumarissimo|do juizado especial)|acao trabalhista rito|acao de conhecimento)\b/.test(value)) return "CONHECIMENTO";
  return null;
}

function movementPhase(value: string): InferredProcessPhase | null {
  // A petition, denial, quotation or mention of a different case is not a phase transition.
  if (/\b(nao|indeferid[ao]|requer|requerid[ao]|pedido|solicita|solicitad[ao]|cancelad[ao]|anulad[ao]|sem efeito|outro processo)\b/.test(value)) return null;
  const explicit = /^(?:iniciad[ao]|abert[ao]|instaurad[ao]|convertid[ao]|iniciada a|aberta a|instaurada a|convertido em|convertida em|inicio d[ao]|abertura d[ao]|instauracao d[ao]) (?:a |o |fase de |fase do |a fase de |o procedimento de |em |para )*(.+)$/.exec(value);
  if (explicit) {
    if (/^cumprimento (?:provisorio |definitivo )?(?:de )?sentenca\b/.test(explicit[1])) return "CUMPRIMENTO";
    if (/^execucao\b/.test(explicit[1])) return "EXECUCAO";
    if (/^instrucao\b/.test(explicit[1])) return "INSTRUCAO";
    if (/^conhecimento\b/.test(explicit[1])) return "CONHECIMENTO";
  }
  if (/^(?:proferida|publicada|registrada) (?:a )?sentenca\b/.test(value) ||
      /^(?:encerrada|concluida) (?:a )?instrucao\b/.test(value)) return "CONHECIMENTO";
  return null;
}

/** Conservative local inference only. No providers, grade assumptions or cross-tramitation history. */
export function inferProcessPhase(source: PhaseSource): InferredProcessPhase | null {
  if (source.phase?.trim()) return null;
  let classDescription = source.caseClassDescription?.trim() || "";
  if (!classDescription && source.providerMetadata && typeof source.providerMetadata === "object") {
    for (const [label, value] of Object.entries(source.providerMetadata)) {
      if (typeof value === "string" && ["classe", "descricao da classe", "class", "class description"].includes(normalize(label))) {
        classDescription = value.trim();
        if (classDescription) break;
      }
    }
  }
  const fromClass = classPhase(normalize(classDescription));
  // Judicial class is more reliable than an old sentence in an execution proceeding.
  if (fromClass === "CUMPRIMENTO" || fromClass === "EXECUCAO") return fromClass;
  const events = [...source.steps];
  if (source.lastMovementText && source.lastMovementAt) {
    events.push({ title: source.lastMovementText, occurredAt: source.lastMovementAt });
  }
  const evidence = events.map(event => ({
    phase: movementPhase(normalize(event.title)), at: event.occurredAt.getTime(),
  })).filter((event): event is { phase: InferredProcessPhase; at: number } => !!event.phase && Number.isFinite(event.at))
    .sort((a, b) => b.at - a.at);
  if (evidence.length) {
    const latest = evidence.filter(e => e.at === evidence[0].at);
    if (new Set(latest.map(e => e.phase)).size !== 1) return null;
    const phase = evidence[0].phase;
    // A later judgment/closure does not by itself undo a previously opened enforcement stage.
    if (phase === "CONHECIMENTO" && evidence.some(e => e.phase === "CUMPRIMENTO" || e.phase === "EXECUCAO")) return null;
    return phase;
  }
  return fromClass;
}

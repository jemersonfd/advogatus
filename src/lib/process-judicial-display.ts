export type JudicialSubjectDisplay = {
  id: string;
  code: string | null;
  description: string;
  sortOrder: number;
};

export type JudicialDisplaySource = {
  tribunal: string | null;
  jurisdiction: string | null;
  courtInstance: string | null;
  caseClassCode: string | null;
  caseClassDescription: string | null;
  caseClassAbbreviation: string | null;
  judicialBody: string | null;
  autuationAt: string | null;
  filingDate: string | null;
  distributedAt: string | null;
  lastDistributionAt: string | null;
  lastMovementAt: string | null;
  lastMovementText: string | null;
  subjects: JudicialSubjectDisplay[];
  pjeAssuntos: string | null;
  providerMetadata: Record<string, string>;
};

export type JudicialDisplayValues = Omit<JudicialDisplaySource, "subjects" | "pjeAssuntos" | "providerMetadata"> & {
  subjects: JudicialSubjectDisplay[];
  legacySubjects: string | null;
};

function normalizeLabel(label: string) {
  return label
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function readLegacyValue(metadata: Record<string, string>, aliases: string[]): string | null {
  const normalizedAliases = new Set(aliases.map(normalizeLabel));
  for (const [key, value] of Object.entries(metadata)) {
    if (normalizedAliases.has(normalizeLabel(key)) && value.trim()) return value.trim();
  }
  return null;
}

function preferStructured(value: string | null, legacy: string | null): string | null {
  return value?.trim() ? value : legacy;
}

export function resolveJudicialDisplayValues(source: JudicialDisplaySource): JudicialDisplayValues {
  const metadata = source.providerMetadata;
  const legacySubjects =
    source.subjects.length > 0
      ? null
      : source.pjeAssuntos?.trim() || readLegacyValue(metadata, ["Assuntos", "Assunto", "Subjects", "Subject"]);

  return {
    tribunal: preferStructured(source.tribunal, readLegacyValue(metadata, ["Tribunal", "Court"])),
    jurisdiction: preferStructured(source.jurisdiction, readLegacyValue(metadata, ["Jurisdição", "Jurisdiction"])),
    courtInstance: preferStructured(
      source.courtInstance,
      readLegacyValue(metadata, ["Grau", "Instância", "Instância / grau", "Court instance"]),
    ),
    caseClassCode: preferStructured(
      source.caseClassCode,
      readLegacyValue(metadata, ["Código da classe", "Classe código", "Class code"]),
    ),
    caseClassDescription: preferStructured(
      source.caseClassDescription,
      readLegacyValue(metadata, ["Classe", "Descrição da classe", "Class", "Class description"]),
    ),
    caseClassAbbreviation: preferStructured(
      source.caseClassAbbreviation,
      readLegacyValue(metadata, ["Abreviação da classe", "Classe abreviada", "Class abbreviation"]),
    ),
    judicialBody: preferStructured(
      source.judicialBody,
      readLegacyValue(metadata, ["Órgão julgador", "Órgão judicial", "Judicial body", "Court body"]),
    ),
    autuationAt: preferStructured(
      source.autuationAt,
      readLegacyValue(metadata, ["Autuação", "Data de autuação", "Autuation date"]),
    ),
    filingDate: preferStructured(
      source.filingDate,
      readLegacyValue(metadata, ["Ajuizamento", "Data de ajuizamento", "Filing date"]),
    ),
    distributedAt: preferStructured(
      source.distributedAt,
      readLegacyValue(metadata, ["Distribuição", "Distribuição original", "Data da distribuição", "Data de distribuição", "Distribuído em", "Original distribution"]),
    ),
    lastDistributionAt: preferStructured(
      source.lastDistributionAt,
      readLegacyValue(metadata, ["Última distribuição", "Data da última distribuição", "Last distribution"]),
    ),
    lastMovementAt: preferStructured(
      source.lastMovementAt,
      readLegacyValue(metadata, ["Data do último movimento", "Última movimentação", "Last movement date"]),
    ),
    lastMovementText: preferStructured(
      source.lastMovementText,
      readLegacyValue(metadata, ["Texto do último movimento", "Último movimento", "Last movement"]),
    ),
    subjects: source.subjects,
    legacySubjects,
  };
}

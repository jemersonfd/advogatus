import type {
  CourtCsvExternalLawyer,
  CourtCsvProcess,
  CourtCsvRepresentation,
} from "./process-court-export";

const ELIGIBLE_LAWYER_ROLES = new Set(["MANAGER", "USER"]);
const BRAZIL_UFS = new Set([
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO",
  "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
  "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
]);

export type OfficeLawyerCandidate = {
  id: string;
  companyId: string | null;
  role: string;
  name: string;
  /** Stored User.oab registration, for example "OAB/PB 12345" or "12345/PB". */
  oab: string | null;
};

export type LawyerMatchWarningCode =
  | "OFFICE_CONTEXT_REQUIRED"
  | "NAME_HOMONYM"
  | "OAB_NAME_CONFLICT"
  | "OAB_OTHER_UF_NOT_MATCHED"
  | "OAB_UF_MISSING_NAME_FALLBACK"
  | "OAB_UF_MISSING_NAME_REVIEW"
  | "SOURCE_IDENTITY_CONFLICT";

export type LawyerMatchWarning = {
  code: LawyerMatchWarningCode;
  lawyerIndexes: number[];
  candidateUserIds: string[];
};

export type CourtLawyerDecision = {
  lawyer: CourtCsvExternalLawyer;
  sourceLawyerIndexes: number[];
  resolution: "INTERNAL" | "EXTERNAL" | "REVIEW";
  method: "OAB_UF" | "FULL_NAME" | null;
  userId: string | null;
  warnings: LawyerMatchWarningCode[];
};

export type CourtInternalPartyRepresentation = {
  userId: string;
  partyIndex: number;
  partyOriginalIdentification: string;
  sources: string[];
};

export type CourtCsvLawyerMapping = {
  rowNumber: number;
  processNumber: string | null;
  responsibleUserIds: string[];
  internalRepresentations: CourtInternalPartyRepresentation[];
  externalLawyers: CourtCsvExternalLawyer[];
  decisions: CourtLawyerDecision[];
  warnings: LawyerMatchWarning[];
  requiresExplicitResponsible: boolean;
  requiresResolution: boolean;
};

type NormalizedOab = {
  key: string | null;
  number: string | null;
  state: string | null;
  hasRegistrationText: boolean;
};

type MergedLawyer = {
  lawyer: CourtCsvExternalLawyer;
  sourceLawyerIndexes: number[];
};

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .trim()
    .replace(/\s+/g, " ");
}

/** Exact full-name normalization: accents, case and repeated spaces only. */
export function normalizeFullLawyerName(value: string | null | undefined): string {
  return normalizeText(value ?? "");
}

function normalizeOabNumber(value: string): string {
  return value.toLocaleUpperCase("pt-BR").replace(/[^A-Z0-9]/g, "");
}

function makeOab(number: string | null | undefined, state: string | null | undefined): NormalizedOab {
  const normalizedNumber = number ? normalizeOabNumber(number) : "";
  const normalizedState = state?.trim().toLocaleUpperCase("pt-BR") ?? "";
  const validState = BRAZIL_UFS.has(normalizedState);
  return {
    key: normalizedNumber && validState ? `${normalizedState}:${normalizedNumber}` : null,
    number: normalizedNumber || null,
    state: validState ? normalizedState : null,
    hasRegistrationText: Boolean(number?.trim() || state?.trim()),
  };
}

function normalizeStoredOab(value: string | null | undefined): NormalizedOab {
  const original = value?.trim() ?? "";
  if (!original) return makeOab(null, null);
  const registration = original
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleUpperCase("pt-BR")
    .replace(/\bOAB\b/g, "")
    .replace(/^\s*N(?:[º°.]|º)?\s*/i, "")
    .replace(/^[\s:/#-]+/, "")
    .trim();
  const ufPattern = [...BRAZIL_UFS].join("|");
  const stateFirst = new RegExp(`^\\s*\\/?\\s*(${ufPattern})\\s*[:#-]?\\s*(\\d[\\dA-Z./-]*)\\s*$`, "i").exec(registration);
  if (stateFirst) return makeOab(stateFirst[2], stateFirst[1]);

  const numberFirst = new RegExp(`^\\s*(\\d[\\dA-Z./-]*?)\\s*[\\s/-]+\\s*(${ufPattern})\\s*$`, "i").exec(registration);
  if (numberFirst) return makeOab(numberFirst[1], numberFirst[2]);

  const digitsOrLetters = registration.match(/\d[\dA-Z./-]*/i)?.[0] ?? null;
  return makeOab(digitsOrLetters, null);
}

function lawyerOab(lawyer: CourtCsvExternalLawyer): NormalizedOab {
  return makeOab(lawyer.oabNumber, lawyer.oabState);
}

function eligibleCandidates(
  candidates: readonly OfficeLawyerCandidate[],
  companyId: string | null | undefined,
): OfficeLawyerCandidate[] {
  const targetCompanyId = companyId?.trim();
  if (!targetCompanyId) return [];
  return candidates.filter((candidate) =>
    candidate.companyId === targetCompanyId &&
    ELIGIBLE_LAWYER_ROLES.has(candidate.role.trim().toLocaleUpperCase("pt-BR")),
  );
}

function sameRepresentation(a: CourtCsvRepresentation, b: CourtCsvRepresentation): boolean {
  return a.partyIndex === b.partyIndex &&
    normalizeText(a.unresolvedPartyReference ?? "") === normalizeText(b.unresolvedPartyReference ?? "");
}

function addRepresentation(
  target: CourtCsvRepresentation[],
  representation: CourtCsvRepresentation,
) {
  const existing = target.find((item) => sameRepresentation(item, representation));
  if (existing) {
    existing.partyOriginalIdentification ??= representation.partyOriginalIdentification;
    existing.sources = [...new Set([...existing.sources, ...representation.sources])];
  } else {
    target.push({
      ...representation,
      sources: [...representation.sources],
    });
  }
}

function cloneLawyer(lawyer: CourtCsvExternalLawyer): CourtCsvExternalLawyer {
  return {
    ...lawyer,
    originalIdentifications: [...lawyer.originalIdentifications],
    representations: lawyer.representations.map((representation) => ({
      ...representation,
      sources: [...representation.sources],
    })),
  };
}

function sameOab(a: CourtCsvExternalLawyer, b: CourtCsvExternalLawyer): boolean {
  const left = lawyerOab(a).key;
  return Boolean(left && left === lawyerOab(b).key);
}

function sameDocument(a: CourtCsvExternalLawyer, b: CourtCsvExternalLawyer): boolean {
  const left = a.document?.replace(/\D/g, "") ?? "";
  const right = b.document?.replace(/\D/g, "") ?? "";
  return Boolean(left && left === right);
}

function hasConflictingStrongIdentity(a: CourtCsvExternalLawyer, b: CourtCsvExternalLawyer): boolean {
  const aOab = lawyerOab(a).key;
  const bOab = lawyerOab(b).key;
  const aDocument = a.document?.replace(/\D/g, "") ?? "";
  const bDocument = b.document?.replace(/\D/g, "") ?? "";
  return Boolean((aOab && bOab && aOab !== bOab) || (aDocument && bDocument && aDocument !== bDocument));
}

function hasConflictingNames(a: CourtCsvExternalLawyer, b: CourtCsvExternalLawyer): boolean {
  const aName = normalizeFullLawyerName(a.name);
  const bName = normalizeFullLawyerName(b.name);
  return Boolean(aName && bName && aName !== bName);
}

function hasSourceIdentityConflict(a: CourtCsvExternalLawyer, b: CourtCsvExternalLawyer): boolean {
  const sharesStrongIdentifier = sameOab(a, b) || sameDocument(a, b);
  if (sharesStrongIdentifier && hasConflictingNames(a, b)) return true;
  const sameName = Boolean(
    normalizeFullLawyerName(a.name) &&
    normalizeFullLawyerName(a.name) === normalizeFullLawyerName(b.name),
  );
  return sameName && hasConflictingStrongIdentity(a, b);
}

function canMergeImportedLawyers(a: CourtCsvExternalLawyer, b: CourtCsvExternalLawyer): boolean {
  if (hasConflictingStrongIdentity(a, b) || hasConflictingNames(a, b)) return false;
  if (sameOab(a, b) || sameDocument(a, b)) return true;
  const aName = normalizeFullLawyerName(a.name);
  return Boolean(aName && aName === normalizeFullLawyerName(b.name));
}

function mergeLawyer(target: CourtCsvExternalLawyer, source: CourtCsvExternalLawyer) {
  target.name ??= source.name;
  target.oabNumber ??= source.oabNumber;
  target.oabState ??= source.oabState;
  target.document ??= source.document;
  target.email ??= source.email;
  if (source.originalIdentification && !target.originalIdentifications.includes(source.originalIdentification)) {
    target.originalIdentifications.push(source.originalIdentification);
  }
  for (const identification of source.originalIdentifications) {
    if (identification && !target.originalIdentifications.includes(identification)) {
      target.originalIdentifications.push(identification);
    }
  }
  for (const representation of source.representations) {
    addRepresentation(target.representations, representation);
  }
}

function coalesceImportedLawyers(
  lawyers: readonly CourtCsvExternalLawyer[],
): { entries: MergedLawyer[]; warnings: LawyerMatchWarning[]; conflictedSourceIndexes: Set<number> } {
  const entries: MergedLawyer[] = [];
  const warnings: LawyerMatchWarning[] = [];
  const conflictedSourceIndexes = new Set<number>();
  for (const source of lawyers) {
    const sameIdentity = entries.find((entry) => canMergeImportedLawyers(entry.lawyer, source));
    if (sameIdentity) {
      mergeLawyer(sameIdentity.lawyer, source);
      sameIdentity.sourceLawyerIndexes.push(source.index);
      continue;
    }

    const conflictingIdentity = entries.find((entry) =>
      hasSourceIdentityConflict(entry.lawyer, source),
    );
    if (conflictingIdentity) {
      for (const index of [...conflictingIdentity.sourceLawyerIndexes, source.index]) {
        conflictedSourceIndexes.add(index);
      }
      warnings.push({
        code: "SOURCE_IDENTITY_CONFLICT",
        lawyerIndexes: [...conflictingIdentity.sourceLawyerIndexes, source.index],
        candidateUserIds: [],
      });
    }
    entries.push({
      lawyer: cloneLawyer(source),
      sourceLawyerIndexes: [source.index],
    });
  }
  return { entries, warnings, conflictedSourceIndexes };
}

function uniqueWarning(warnings: LawyerMatchWarning[], warning: LawyerMatchWarning) {
  const indexes = [...new Set(warning.lawyerIndexes)].sort((a, b) => a - b);
  const users = [...new Set(warning.candidateUserIds)].sort();
  if (warnings.some((item) =>
    item.code === warning.code &&
    [...item.lawyerIndexes].sort((a, b) => a - b).join(",") === indexes.join(",") &&
    [...item.candidateUserIds].sort().join(",") === users.join(","),
  )) return;
  warnings.push({ ...warning, lawyerIndexes: indexes, candidateUserIds: users });
}

function decisionForLawyer(
  entry: MergedLawyer,
  candidates: readonly OfficeLawyerCandidate[],
  warnings: LawyerMatchWarning[],
  officeContextAvailable: boolean,
  sourceIdentityConflict: boolean,
): CourtLawyerDecision {
  const lawyer = entry.lawyer;
  const nameKey = normalizeFullLawyerName(lawyer.name);
  const importedOab = lawyerOab(lawyer);
  const applicableWarnings: LawyerMatchWarningCode[] = [];
  const addWarning = (
    code: LawyerMatchWarningCode,
    candidateUsers: readonly OfficeLawyerCandidate[] = [],
  ) => {
    applicableWarnings.push(code);
    uniqueWarning(warnings, {
      code,
      lawyerIndexes: entry.sourceLawyerIndexes,
      candidateUserIds: candidateUsers.map((candidate) => candidate.id),
    });
  };

  if (!officeContextAvailable) {
    addWarning("OFFICE_CONTEXT_REQUIRED");
    return {
      lawyer,
      sourceLawyerIndexes: entry.sourceLawyerIndexes,
      resolution: "REVIEW",
      method: null,
      userId: null,
      warnings: applicableWarnings,
    };
  }

  if (sourceIdentityConflict) {
    addWarning("SOURCE_IDENTITY_CONFLICT");
    return {
      lawyer,
      sourceLawyerIndexes: entry.sourceLawyerIndexes,
      resolution: "REVIEW",
      method: null,
      userId: null,
      warnings: applicableWarnings,
    };
  }

  const exactOabMatches = importedOab.key
    ? candidates.filter((candidate) => normalizeStoredOab(candidate.oab).key === importedOab.key)
    : [];
  if (exactOabMatches.length > 1) {
    addWarning("NAME_HOMONYM", exactOabMatches);
    return {
      lawyer,
      sourceLawyerIndexes: entry.sourceLawyerIndexes,
      resolution: "REVIEW",
      method: null,
      userId: null,
      warnings: applicableWarnings,
    };
  }

  if (exactOabMatches.length === 1) {
    const match = exactOabMatches[0];
    const matchName = normalizeFullLawyerName(match.name);
    if (nameKey && matchName && nameKey !== matchName) {
      addWarning("OAB_NAME_CONFLICT", [match]);
      return {
        lawyer,
        sourceLawyerIndexes: entry.sourceLawyerIndexes,
        resolution: "REVIEW",
        method: null,
        userId: null,
        warnings: applicableWarnings,
      };
    }

    const sameNameOtherUsers = candidates.filter((candidate) =>
      candidate.id !== match.id &&
      nameKey &&
      normalizeFullLawyerName(candidate.name) === nameKey,
    );
    if (sameNameOtherUsers.length > 0) addWarning("NAME_HOMONYM", [match, ...sameNameOtherUsers]);
    return {
      lawyer,
      sourceLawyerIndexes: entry.sourceLawyerIndexes,
      resolution: "INTERNAL",
      method: "OAB_UF",
      userId: match.id,
      warnings: applicableWarnings,
    };
  }

  const exactNameMatches = nameKey
    ? candidates.filter((candidate) => normalizeFullLawyerName(candidate.name) === nameKey)
    : [];
  if (exactNameMatches.length > 1) {
    addWarning("NAME_HOMONYM", exactNameMatches);
    return {
      lawyer,
      sourceLawyerIndexes: entry.sourceLawyerIndexes,
      resolution: "REVIEW",
      method: null,
      userId: null,
      warnings: applicableWarnings,
    };
  }

  if (exactNameMatches.length === 1) {
    const match = exactNameMatches[0];
    const candidateOab = normalizeStoredOab(match.oab);
    if (importedOab.hasRegistrationText && candidateOab.hasRegistrationText) {
      const missingNumber = !importedOab.number || !candidateOab.number;
      const differentNumber = importedOab.number !== candidateOab.number;
      const differentState = Boolean(
        importedOab.state && candidateOab.state && importedOab.state !== candidateOab.state,
      );
      if (missingNumber || differentNumber || differentState) {
        addWarning("OAB_NAME_CONFLICT", [match]);
        return {
          lawyer,
          sourceLawyerIndexes: entry.sourceLawyerIndexes,
          resolution: "REVIEW",
          method: null,
          userId: null,
          warnings: applicableWarnings,
        };
      }
      if (!importedOab.state || !candidateOab.state) {
        addWarning("OAB_UF_MISSING_NAME_FALLBACK", [match]);
      }
    }
    return {
      lawyer,
      sourceLawyerIndexes: entry.sourceLawyerIndexes,
      resolution: "INTERNAL",
      method: "FULL_NAME",
      userId: match.id,
      warnings: applicableWarnings,
    };
  }

  if (importedOab.number) {
    const otherStateCandidates = candidates.filter((candidate) => {
      const candidateOab = normalizeStoredOab(candidate.oab);
      return candidateOab.number === importedOab.number &&
        Boolean(candidateOab.state) &&
        candidateOab.state !== importedOab.state;
    });
    if (otherStateCandidates.length > 0) {
      addWarning("OAB_OTHER_UF_NOT_MATCHED", otherStateCandidates);
      return {
        lawyer,
        sourceLawyerIndexes: entry.sourceLawyerIndexes,
        resolution: "REVIEW",
        method: null,
        userId: null,
        warnings: applicableWarnings,
      };
    }

    const sameNumberWithoutUfCandidates = candidates.filter((candidate) => {
      const candidateOab = normalizeStoredOab(candidate.oab);
      return candidateOab.number === importedOab.number && !candidateOab.state;
    });
    if (sameNumberWithoutUfCandidates.length > 0) {
      addWarning("OAB_UF_MISSING_NAME_REVIEW", sameNumberWithoutUfCandidates);
      return {
        lawyer,
        sourceLawyerIndexes: entry.sourceLawyerIndexes,
        resolution: "REVIEW",
        method: null,
        userId: null,
        warnings: applicableWarnings,
      };
    }
  }

  return {
    lawyer,
    sourceLawyerIndexes: entry.sourceLawyerIndexes,
    resolution: "EXTERNAL",
    method: null,
    userId: null,
    warnings: applicableWarnings,
  };
}

export function matchCourtCsvProcessLawyers(
  process: CourtCsvProcess,
  allCandidates: readonly OfficeLawyerCandidate[],
  companyId: string | null | undefined,
): CourtCsvLawyerMapping {
  const officeId = companyId?.trim() ?? "";
  const candidates = eligibleCandidates(allCandidates, officeId);
  const coalesced = coalesceImportedLawyers(process.externalLawyers);
  const warnings = [...coalesced.warnings];
  const decisions = coalesced.entries.map((entry) =>
    decisionForLawyer(
      entry,
      candidates,
      warnings,
      Boolean(officeId),
      entry.sourceLawyerIndexes.some((index) => coalesced.conflictedSourceIndexes.has(index)),
    ),
  );
  const responsibleUserIds: string[] = [];
  const internalRepresentations: CourtInternalPartyRepresentation[] = [];
  const externalLawyers: CourtCsvExternalLawyer[] = [];

  for (const decision of decisions) {
    if (decision.resolution === "EXTERNAL") {
      externalLawyers.push({
        ...decision.lawyer,
        index: externalLawyers.length,
      });
      continue;
    }
    if (decision.resolution !== "INTERNAL" || !decision.userId) continue;
    if (!responsibleUserIds.includes(decision.userId)) responsibleUserIds.push(decision.userId);
    for (const representation of decision.lawyer.representations) {
      if (representation.partyIndex === null || !representation.partyOriginalIdentification) continue;
      const existing = internalRepresentations.find((item) =>
        item.userId === decision.userId && item.partyIndex === representation.partyIndex,
      );
      if (existing) {
        existing.sources = [...new Set([...existing.sources, ...representation.sources])];
      } else {
        internalRepresentations.push({
          userId: decision.userId,
          partyIndex: representation.partyIndex,
          partyOriginalIdentification: representation.partyOriginalIdentification,
          sources: [...representation.sources],
        });
      }
    }
  }

  return {
    rowNumber: process.rowNumber,
    processNumber: process.number,
    responsibleUserIds,
    internalRepresentations,
    externalLawyers,
    decisions,
    warnings,
    requiresExplicitResponsible: responsibleUserIds.length === 0,
    requiresResolution: decisions.some((decision) => decision.resolution === "REVIEW"),
  };
}

/**
 * Keeps one output per CSV row: duplicate CNJs are never merged here.
 */
export function matchCourtCsvRecordsLawyers(
  processes: readonly CourtCsvProcess[],
  allCandidates: readonly OfficeLawyerCandidate[],
  companyId: string | null | undefined,
): CourtCsvLawyerMapping[] {
  return processes.map((process) =>
    matchCourtCsvProcessLawyers(process, allCandidates, companyId),
  );
}

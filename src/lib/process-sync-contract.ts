import crypto from "node:crypto";

export const DATA_PROVIDERS = ["DATAJUD", "JUDIT"] as const;
export type DataProvider = (typeof DATA_PROVIDERS)[number];

export type ProviderAvailability = {
  provider: DataProvider;
  available: boolean;
  reason?: string;
};

export function isDataProvider(value: unknown): value is DataProvider {
  return typeof value === "string" && (DATA_PROVIDERS as readonly string[]).includes(value);
}

/** Escolha manual só é aceita quando é uma fonte reconhecida; sem escolha usa o padrão. */
export function resolveSyncProvider(
  requestedProvider: unknown,
  configuredDefault: unknown
): DataProvider | null {
  if (requestedProvider !== undefined && requestedProvider !== null) {
    return isDataProvider(requestedProvider) ? requestedProvider : null;
  }
  return isDataProvider(configuredDefault) ? configuredDefault : "DATAJUD";
}

/** Precedência: processo explícito, cliente (DataJud se não configurado), e escritório sem cliente. */
export function resolveProcessDataProvider(
  processOverride: unknown,
  clientProvider: unknown,
  companyDefault: unknown,
  juditTrackingActive = false,
  clientExists = false
): DataProvider {
  if (juditTrackingActive) return "JUDIT";
  const resolvedClientProvider = isDataProvider(clientProvider)
    ? clientProvider
    : clientExists
      ? "DATAJUD"
      : null;
  return (
    (isDataProvider(processOverride) ? processOverride : null) ??
    resolvedClientProvider ??
    resolveSyncProvider(undefined, companyDefault) ??
    "DATAJUD"
  );
}

export function providerAvailability(
  defaultProvider: unknown,
  hasDatajudCredential: boolean,
  hasJuditCredential: boolean
): { defaultProvider: DataProvider; providers: ProviderAvailability[] } {
  const resolvedDefault = resolveSyncProvider(undefined, defaultProvider) ?? "DATAJUD";
  return {
    defaultProvider: resolvedDefault,
    providers: [
      {
        provider: "DATAJUD",
        available: hasDatajudCredential,
        reason: hasDatajudCredential ? undefined : "Credencial DataJud não configurada.",
      },
      {
        provider: "JUDIT",
        available: hasJuditCredential,
        reason: hasJuditCredential ? undefined : "Credencial Judit não configurada.",
      },
    ],
  };
}

/** Processos já importados pela Judit devem reutilizar o datalake antes de abrir nova captura. */
export function shouldCheckJuditCache(
  lastSyncProvider: unknown,
  hasPjeCredential: boolean
): boolean {
  return lastSyncProvider === "JUDIT" || !hasPjeCredential;
}

/** Inclui a fonte no hash para uma movimentação Judit não colidir com DataJud. */
export function externalMovementHash(
  provider: DataProvider,
  externalReference: string | number | null,
  title: string,
  occurredAt: Date
): string {
  const hash = crypto.createHash("sha256");
  hash.update(provider);
  hash.update("|");
  hash.update(String(externalReference ?? ""));
  hash.update("|");
  hash.update(title);
  hash.update("|");
  hash.update(occurredAt.toISOString());
  return hash.digest("hex");
}

/** A Judit pode repetir o mesmo ato com IDs e segundos diferentes no mesmo minuto. */
export function juditMovementMinuteKey(title: string, occurredAt: Date): string {
  const normalizedTitle = title
    .normalize("NFKC")
    .replace(/\p{C}+/gu, " ")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("pt-BR");
  const phaseTitle = normalizedTitle.replace(
    /^(expedido\(a\)\s+(?:intimação|notificação)\s+a\(o\))\s+.+$/u,
    "$1"
  );
  return `${phaseTitle}|${Math.floor(occurredAt.getTime() / 60_000)}`;
}

/** ADMIN é global; demais perfis só podem sincronizar processos do escritório. */
export function canSyncProcess(
  user: { role: string; companyId?: string | null },
  processCompanyId: string
): boolean {
  return user.role === "ADMIN" || user.companyId === processCompanyId;
}
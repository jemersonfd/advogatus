export type ProcessPjeAssignee = {
  user: {
    companyId: string | null;
    role: string;
    pjeCredential: {
      companyId: string;
      customerKey: string;
      status: string;
    } | null;
  };
};

export function uniqueProcessAssigneeIds(ids: string[]): string[] {
  return [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
}

export function assertValidProcessAssignees(
  requestedIds: string[],
  eligibleIds: string[],
): void {
  if (requestedIds.length === 0) {
    throw new Error("Selecione ao menos um advogado responsável.");
  }
  const eligible = new Set(eligibleIds);
  if (requestedIds.some((id) => !eligible.has(id))) {
    throw new Error("Um ou mais responsáveis são inválidos ou não pertencem a este escritório.");
  }
}

export type ProcessPjeRequester = {
  id: string;
  companyId: string | null;
  role: string;
  pjeCredential: {
    companyId: string;
    customerKey: string;
    status: string;
  } | null;
};

export function processPjeRequesterCustomerKey(
  requester: ProcessPjeRequester | null,
  companyId: string,
): string | null {
  if (
    !requester ||
    requester.companyId !== companyId ||
    (requester.role !== "MANAGER" && requester.role !== "USER") ||
    requester.pjeCredential?.companyId !== companyId ||
    requester.pjeCredential.status !== "CONFIGURED"
  ) {
    return null;
  }
  return requester.pjeCredential.customerKey;
}

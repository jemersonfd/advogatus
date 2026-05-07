import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { ROLES } from "@/lib/roles";

/* ─── Types ─── */

export type FinancialProjectionItem = {
  key: "ativo" | "em_risco" | "outros";
  label: string;
  value: number;
  count: number;
};

export type FinancialProjectionData = {
  total: number;
  items: FinancialProjectionItem[];
};

export type InstallmentPoint = {
  year: number;
  month: number;
  /** Parcelas vencidas (dueDate < agora) — histórico */
  historicoAmount: number;
  /** Parcelas a vencer (dueDate >= agora) — projeção */
  projecaoAmount: number;
};

export type MonthPoint = {
  year: number;
  month: number;
  count: number;
};

export type AnalyticsData = {
  financialProjection: FinancialProjectionData;
  installments: InstallmentPoint[];
  processGrowth: MonthPoint[];
  clientGrowth: MonthPoint[];
};

/* ─── Helpers ─── */

type CompanyScope = { companyId?: string | null; isAdmin: boolean };

function processWhere(scope: CompanyScope) {
  return scope.isAdmin && !scope.companyId
    ? Prisma.empty
    : Prisma.sql`AND p."companyId" = ${scope.companyId!}`;
}

function installmentWhere(scope: CompanyScope) {
  return scope.isAdmin && !scope.companyId
    ? Prisma.empty
    : Prisma.sql`AND fa."companyId" = ${scope.companyId!}`;
}

function companyFilter(scope: CompanyScope) {
  return scope.isAdmin && !scope.companyId ? {} : { companyId: scope.companyId! };
}

/* ─── Query functions ─── */

/**
 * Projeção financeira: soma de Process.caseValue para processos ATIVOS,
 * agrupados em três buckets:
 *   - Ativo     : risco null | MUITO_BAIXO | BAIXO (sem exposição significativa)
 *   - Em Risco  : risco ALTO | MUITO_ALTO
 *   - Outros    : risco MEDIO
 */
export async function getFinancialProjection(
  scope: CompanyScope,
): Promise<FinancialProjectionData> {
  const groups = await prisma.process.groupBy({
    by: ["risk"],
    where: { ...companyFilter(scope), status: "ACTIVE", caseValue: { gt: 0 } },
    _sum: { caseValue: true },
    _count: { _all: true },
  });

  const buckets: Record<"ativo" | "em_risco" | "outros", { value: number; count: number }> = {
    ativo: { value: 0, count: 0 },
    em_risco: { value: 0, count: 0 },
    outros: { value: 0, count: 0 },
  };

  for (const g of groups) {
    const sum = g._sum.caseValue ?? 0;
    const cnt = g._count._all;
    const risk = g.risk ?? "NULL";
    if (risk === "ALTO" || risk === "MUITO_ALTO") {
      buckets.em_risco.value += sum;
      buckets.em_risco.count += cnt;
    } else if (risk === "MEDIO") {
      buckets.outros.value += sum;
      buckets.outros.count += cnt;
    } else {
      // NULL | MUITO_BAIXO | BAIXO
      buckets.ativo.value += sum;
      buckets.ativo.count += cnt;
    }
  }

  const LABELS: Record<string, string> = {
    ativo: "Ativo",
    em_risco: "Em Risco",
    outros: "Outros",
  };

  const total = Object.values(buckets).reduce((s, b) => s + b.value, 0);
  const items = (["em_risco", "ativo", "outros"] as const)
    .filter((k) => buckets[k].count > 0)
    .map((k) => ({ key: k, label: LABELS[k], ...buckets[k] }));

  return { total, items };
}

/**
 * Parcelas de acordos financeiros agrupadas por ano/mês.
 * Divide em histórico (dueDate passado) e projeção (dueDate futuro).
 * Retorna todos os anos disponíveis para que o componente client possa
 * oferecer seletor de ano sem precisar de um novo fetch.
 */
export async function getInstallmentsByMonth(
  scope: CompanyScope,
): Promise<InstallmentPoint[]> {
  const iWhere = installmentWhere(scope);

  const rows = await prisma.$queryRaw<
    Array<{
      year: number;
      month: number;
      historico_amount: number;
      projecao_amount: number;
    }>
  >`
    SELECT
      EXTRACT(YEAR  FROM i."dueDate")::int  AS year,
      EXTRACT(MONTH FROM i."dueDate")::int  AS month,
      SUM(CASE WHEN i."dueDate" <  NOW() THEN i."amount" ELSE 0 END)::float AS historico_amount,
      SUM(CASE WHEN i."dueDate" >= NOW() THEN i."amount" ELSE 0 END)::float AS projecao_amount
    FROM "AgreementInstallment" i
    JOIN "FinancialAgreement" fa ON fa.id = i."agreementId"
    WHERE 1=1 ${iWhere}
    GROUP BY 1, 2
    ORDER BY 1, 2
  `;

  return rows.map((r) => ({
    year: Number(r.year),
    month: Number(r.month),
    historicoAmount: Number(r.historico_amount),
    projecaoAmount: Number(r.projecao_amount),
  }));
}

/**
 * Processos ATIVOS criados por mês nos últimos 24 meses.
 */
export async function getProcessGrowth(scope: CompanyScope): Promise<MonthPoint[]> {
  const pWhere = processWhere(scope);

  const rows = await prisma.$queryRaw<Array<{ year: number; month: number; count: number }>>`
    SELECT
      EXTRACT(YEAR  FROM p."createdAt")::int AS year,
      EXTRACT(MONTH FROM p."createdAt")::int AS month,
      COUNT(*)::int                          AS count
    FROM "Process" p
    WHERE p."status" = 'ACTIVE'
      AND p."createdAt" >= NOW() - INTERVAL '12 months'
      ${pWhere}
    GROUP BY 1, 2
    ORDER BY 1, 2
  `;

  return rows.map((r) => ({
    year: Number(r.year),
    month: Number(r.month),
    count: Number(r.count),
  }));
}

/**
 * Clientes distintos com processos ATIVOS, agrupados por mês de criação
 * do processo, nos últimos 12 meses.
 */
export async function getClientGrowth(scope: CompanyScope): Promise<MonthPoint[]> {
  const pWhere = processWhere(scope);

  const rows = await prisma.$queryRaw<Array<{ year: number; month: number; count: number }>>`
    SELECT
      EXTRACT(YEAR  FROM p."createdAt")::int AS year,
      EXTRACT(MONTH FROM p."createdAt")::int AS month,
      COUNT(DISTINCT p."clientId")::int      AS count
    FROM "Process" p
    WHERE p."status" = 'ACTIVE'
      AND p."clientId" IS NOT NULL
      AND p."createdAt" >= NOW() - INTERVAL '12 months'
      ${pWhere}
    GROUP BY 1, 2
    ORDER BY 1, 2
  `;

  return rows.map((r) => ({
    year: Number(r.year),
    month: Number(r.month),
    count: Number(r.count),
  }));
}

/* ─── Composed entry-point ─── */

const EMPTY: AnalyticsData = {
  financialProjection: { total: 0, items: [] },
  installments: [],
  processGrowth: [],
  clientGrowth: [],
};

export async function getAnalyticsData(session: {
  user: { role: string; companyId?: string | null };
}): Promise<AnalyticsData> {
  const { role, companyId } = session.user;
  const isAdmin = role === ROLES.ADMIN;

  if (!isAdmin && !companyId) return EMPTY;

  const scope: CompanyScope = { companyId, isAdmin };

  const [financialProjection, installments, processGrowth, clientGrowth] = await Promise.all([
    getFinancialProjection(scope),
    getInstallmentsByMonth(scope),
    getProcessGrowth(scope),
    getClientGrowth(scope),
  ]);

  return { financialProjection, installments, processGrowth, clientGrowth };
}

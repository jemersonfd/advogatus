import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { ROLES } from "@/lib/roles";

export type FinancialProjectionItem = {
  key: string;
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
  pastAmount: number;
  futureAmount: number;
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

  const companyFilter = isAdmin && !companyId ? {} : { companyId: companyId! };
  const processWhere = companyId ? Prisma.sql`AND p."companyId" = ${companyId}` : Prisma.empty;
  const installmentWhere = companyId ? Prisma.sql`AND fa."companyId" = ${companyId}` : Prisma.empty;

  const [projectionGroups, installmentRows, processRows, clientRows] = await Promise.all([
    prisma.process.groupBy({
      by: ["risk"],
      where: { ...companyFilter, status: "ACTIVE", caseValue: { gt: 0 } },
      _sum: { caseValue: true },
      _count: { _all: true },
    }),

    prisma.$queryRaw<Array<{ year: number; month: number; past_amount: number; future_amount: number }>>`
      SELECT
        EXTRACT(YEAR FROM i."dueDate")::int            AS year,
        EXTRACT(MONTH FROM i."dueDate")::int           AS month,
        SUM(CASE WHEN i."dueDate" < NOW() THEN i."amount" ELSE 0 END)::float AS past_amount,
        SUM(CASE WHEN i."dueDate" >= NOW() THEN i."amount" ELSE 0 END)::float AS future_amount
      FROM "AgreementInstallment" i
      JOIN "FinancialAgreement" fa ON fa.id = i."agreementId"
      WHERE 1=1 ${installmentWhere}
      GROUP BY 1, 2
      ORDER BY 1, 2
    `,

    prisma.$queryRaw<Array<{ year: number; month: number; count: number }>>`
      SELECT
        EXTRACT(YEAR FROM p."createdAt")::int AS year,
        EXTRACT(MONTH FROM p."createdAt")::int AS month,
        COUNT(*)::int                          AS count
      FROM "Process" p
      WHERE p."status" = 'ACTIVE'
        AND p."createdAt" >= NOW() - INTERVAL '24 months'
        ${processWhere}
      GROUP BY 1, 2
      ORDER BY 1, 2
    `,

    prisma.$queryRaw<Array<{ year: number; month: number; count: number }>>`
      SELECT
        EXTRACT(YEAR FROM p."createdAt")::int  AS year,
        EXTRACT(MONTH FROM p."createdAt")::int AS month,
        COUNT(DISTINCT p."clientId")::int      AS count
      FROM "Process" p
      WHERE p."status" = 'ACTIVE'
        AND p."clientId" IS NOT NULL
        AND p."createdAt" >= NOW() - INTERVAL '24 months'
        ${processWhere}
      GROUP BY 1, 2
      ORDER BY 1, 2
    `,
  ]);

  const buckets: Record<string, { value: number; count: number }> = {
    alto: { value: 0, count: 0 },
    medio: { value: 0, count: 0 },
    baixo: { value: 0, count: 0 },
    sem: { value: 0, count: 0 },
  };

  for (const g of projectionGroups) {
    const sum = g._sum.caseValue ?? 0;
    const cnt = g._count._all;
    const risk = g.risk ?? "NULL";
    if (risk === "MUITO_ALTO" || risk === "ALTO") {
      buckets.alto.value += sum; buckets.alto.count += cnt;
    } else if (risk === "MEDIO") {
      buckets.medio.value += sum; buckets.medio.count += cnt;
    } else if (risk === "BAIXO" || risk === "MUITO_BAIXO") {
      buckets.baixo.value += sum; buckets.baixo.count += cnt;
    } else {
      buckets.sem.value += sum; buckets.sem.count += cnt;
    }
  }

  const LABELS: Record<string, string> = {
    alto: "Alto risco",
    medio: "Médio risco",
    baixo: "Baixo risco",
    sem: "Sem classificação",
  };

  const total = Object.values(buckets).reduce((s, b) => s + b.value, 0);
  const items = Object.entries(buckets)
    .filter(([, b]) => b.count > 0)
    .map(([k, b]) => ({ key: k, label: LABELS[k], ...b }));

  return {
    financialProjection: { total, items },
    installments: installmentRows.map((r) => ({
      year: Number(r.year),
      month: Number(r.month),
      pastAmount: Number(r.past_amount),
      futureAmount: Number(r.future_amount),
    })),
    processGrowth: processRows.map((r) => ({
      year: Number(r.year),
      month: Number(r.month),
      count: Number(r.count),
    })),
    clientGrowth: clientRows.map((r) => ({
      year: Number(r.year),
      month: Number(r.month),
      count: Number(r.count),
    })),
  };
}

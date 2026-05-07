"use client";

import { useState, useMemo } from "react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import type { AnalyticsData } from "@/lib/analytics-data";

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const RISK_COLORS: Record<string, string> = {
  alto: "#ef4444",
  medio: "#f59e0b",
  baixo: "#22c55e",
  sem: "#94a3b8",
};

function fmtBRL(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  }).format(value);
}

function fmtBRLShort(value: number) {
  if (value >= 1_000_000) return `R$\u00a0${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `R$\u00a0${(value / 1_000).toFixed(0)}K`;
  return fmtBRL(value);
}

function CardShell({ title, subtitle, action, children }: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h2>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">{subtitle}</p>
          )}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex h-40 items-center justify-center">
      <p className="text-sm text-slate-400 dark:text-zinc-500">{message}</p>
    </div>
  );
}

function FinancialProjectionCard({ data }: { data: AnalyticsData["financialProjection"] }) {
  if (data.total === 0 && data.items.length === 0) {
    return (
      <CardShell
        title="Projeção Financeira"
        subtitle="Valor total dos processos ativos em aberto"
      >
        <EmptyState message="Nenhum processo ativo com valor da causa cadastrado." />
      </CardShell>
    );
  }

  return (
    <CardShell
      title="Projeção Financeira"
      subtitle="Valor total dos processos ativos em aberto"
    >
      <div className="mb-6">
        <p className="text-3xl font-bold text-slate-900 dark:text-white">{fmtBRL(data.total)}</p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
          Soma dos valores da causa de todos os processos ativos
        </p>
      </div>

      {data.items.length > 0 && (
        <div className="space-y-3">
          {data.items.map((item) => {
            const pct = data.total > 0 ? (item.value / data.total) * 100 : 0;
            return (
              <div key={item.key}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-zinc-300">{item.label}</span>
                  <span className="text-slate-500 dark:text-zinc-400">
                    {fmtBRL(item.value)} &middot; {item.count} proc.
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                  <div
                    className="h-2 rounded-full transition-all duration-500"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: RISK_COLORS[item.key] ?? "#94a3b8",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </CardShell>
  );
}

function InstallmentsChart({ installments }: { installments: AnalyticsData["installments"] }) {
  const availableYears = useMemo(() => {
    const years = [...new Set(installments.map((d) => d.year))].sort((a, b) => b - a);
    if (years.length === 0) years.push(new Date().getFullYear());
    return years;
  }, [installments]);

  const [selectedYear, setSelectedYear] = useState<number>(() => {
    const cur = new Date().getFullYear();
    return availableYears.includes(cur) ? cur : availableYears[0];
  });

  const chartData = useMemo(() => {
    return MONTHS.map((label, i) => {
      const month = i + 1;
      const found = installments.find((d) => d.year === selectedYear && d.month === month);
      return {
        label,
        "Vencidas": found?.pastAmount ?? 0,
        "A vencer": found?.futureAmount ?? 0,
      };
    });
  }, [installments, selectedYear]);

  const hasData = chartData.some((d) => d["Vencidas"] > 0 || d["A vencer"] > 0);

  return (
    <CardShell
      title="Contratos — Parcelas Mensais"
      subtitle="Histórico e projeção de parcelas de acordos financeiros"
      action={
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-zinc-700 dark:bg-zinc-800">
          {availableYears.map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => setSelectedYear(y)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                selectedYear === y
                  ? "bg-white text-slate-900 shadow-sm dark:bg-zinc-700 dark:text-white"
                  : "text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              {y}
            </button>
          ))}
        </div>
      }
    >
      {!hasData ? (
        <EmptyState message="Nenhuma parcela registrada para este ano." />
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: "#94a3b8" }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tickFormatter={fmtBRLShort}
              tick={{ fontSize: 11, fill: "#94a3b8" }}
              axisLine={false}
              tickLine={false}
              width={72}
            />
            <Tooltip
              formatter={(value) => fmtBRL(Number(value))}
              contentStyle={{
                borderRadius: "10px",
                border: "1px solid #e2e8f0",
                fontSize: "12px",
              }}
            />
            <Legend wrapperStyle={{ fontSize: "12px" }} />
            <Bar dataKey="Vencidas" stackId="a" fill="#1a4f7e" radius={[0, 0, 0, 0]} />
            <Bar dataKey="A vencer" stackId="a" fill="#7eb4e0" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </CardShell>
  );
}

function GrowthChart({
  title,
  subtitle,
  data,
  color,
  dataKey,
  label,
  emptyMessage,
}: {
  title: string;
  subtitle: string;
  data: { year: number; month: number; count: number }[];
  color: string;
  dataKey: string;
  label: string;
  emptyMessage: string;
}) {
  const chartData = useMemo(() => {
    const now = new Date();
    const points: { label: string; [k: string]: number | string }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const year = d.getFullYear();
      const month = d.getMonth() + 1;
      const found = data.find((r) => r.year === year && r.month === month);
      points.push({ label: `${MONTHS[d.getMonth()]}/${String(year).slice(2)}`, [dataKey]: found?.count ?? 0 });
    }
    return points;
  }, [data, dataKey]);

  const hasData = chartData.some((d) => (d[dataKey] as number) > 0);

  return (
    <CardShell title={title} subtitle={subtitle}>
      {!hasData ? (
        <EmptyState message={emptyMessage} />
      ) : (
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10, fill: "#94a3b8" }}
              axisLine={false}
              tickLine={false}
              interval={1}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 11, fill: "#94a3b8" }}
              axisLine={false}
              tickLine={false}
              width={32}
            />
            <Tooltip
              formatter={(value) => [Number(value), label]}
              contentStyle={{
                borderRadius: "10px",
                border: "1px solid #e2e8f0",
                fontSize: "12px",
              }}
            />
            <Line
              type="monotone"
              dataKey={dataKey}
              name={label}
              stroke={color}
              strokeWidth={2}
              dot={{ r: 3, fill: color }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </CardShell>
  );
}

export function AnalyticsGrid({ data }: { data: AnalyticsData }) {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
          Visão analítica e financeira do escritório.
        </p>
      </div>

      <FinancialProjectionCard data={data.financialProjection} />

      <InstallmentsChart installments={data.installments} />

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <GrowthChart
          title="Crescimento de Processos"
          subtitle="Novos processos ativos por mês (últimos 12 meses)"
          data={data.processGrowth}
          color="#1a4f7e"
          dataKey="processos"
          label="Processos"
          emptyMessage="Nenhum processo ativo registrado nos últimos 12 meses."
        />
        <GrowthChart
          title="Crescimento de Clientes"
          subtitle="Clientes com processos ativos por mês (últimos 12 meses)"
          data={data.clientGrowth}
          color="#0d9488"
          dataKey="clientes"
          label="Clientes"
          emptyMessage="Nenhum cliente com processo ativo nos últimos 12 meses."
        />
      </div>
    </div>
  );
}

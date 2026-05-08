"use client";

import { useState } from "react";
import { HomeWidgetGrid } from "@/components/dashboard/home-widget-grid";
import { AnalyticsGrid } from "@/components/dashboard/analytics-grid";
import type { HomeWidgetData } from "@/lib/home-widget-data";
import type { AnalyticsData } from "@/lib/analytics-data";

type Tab = "resumo" | "dashboard";

export function HomeTabs({
  userId,
  role,
  widgetData,
  analyticsData,
}: {
  userId: string;
  role: string;
  widgetData: HomeWidgetData;
  analyticsData: AnalyticsData | null;
}) {
  const [tab, setTab] = useState<Tab>("resumo");

  if (!analyticsData) {
    return <HomeWidgetGrid userId={userId} role={role} data={widgetData} />;
  }

  return (
    <div className="flex flex-col gap-0">
      <div className="mb-6 flex items-center gap-1 border-b border-slate-200 dark:border-zinc-800">
        <TabButton active={tab === "resumo"} onClick={() => setTab("resumo")}>
          <HomeTabIcon />
          Resumo Operacional
        </TabButton>
        <TabButton active={tab === "dashboard"} onClick={() => setTab("dashboard")}>
          <ChartTabIcon />
          Dashboard
        </TabButton>
      </div>

      {tab === "resumo" && (
        <HomeWidgetGrid userId={userId} role={role} data={widgetData} />
      )}
      {tab === "dashboard" && (
        <AnalyticsGrid data={analyticsData} />
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition-colors ${
        active
          ? "text-brand-600 dark:text-brand-400"
          : "text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200"
      }`}
    >
      {children}
      {active && (
        <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-brand-600 dark:bg-brand-400" />
      )}
    </button>
  );
}

function HomeTabIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 10.5L12 3l9 7.5" />
      <path d="M5.25 9.75V21h13.5V9.75" />
    </svg>
  );
}

function ChartTabIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="12" width="4" height="9" rx="1" />
      <rect x="10" y="7" width="4" height="14" rx="1" />
      <rect x="17" y="3" width="4" height="18" rx="1" />
    </svg>
  );
}

"use client";

import { useState } from "react";
import { ProfileForm } from "@/components/account/profile-form";
import { ChangePasswordForm } from "@/components/account/change-password-form";
import { NotificationsForm } from "@/components/account/notifications-form";

type Initial = {
  name: string;
  username: string;
  email: string | null;
  phone: string | null;
  oab: string | null;
  avatarUrl: string | null;
  notificationsEnabled: boolean;
  notificationLeadMinutes: number;
};

type TabKey = "dados" | "senha" | "notif";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "dados", label: "Dados pessoais" },
  { key: "senha", label: "Senha" },
  { key: "notif", label: "Notificações" },
];

export function ProfileTabs({
  initial,
  roleLabel,
  showOab,
  emailRequired,
}: {
  initial: Initial;
  roleLabel: string;
  showOab: boolean;
  emailRequired: boolean;
}) {
  const [tab, setTab] = useState<TabKey>("dados");

  return (
    <div className="space-y-5">
      {/* Tab nav */}
      <div role="tablist" className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setTab(t.key)}
              className={`flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                active
                  ? "bg-brand text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div role="tabpanel">
        {tab === "dados" && (
          <ProfileForm
            initial={{
              name: initial.name,
              username: initial.username,
              email: initial.email,
              phone: initial.phone,
              oab: initial.oab,
              avatarUrl: initial.avatarUrl,
            }}
            roleLabel={roleLabel}
            showOab={showOab}
            emailRequired={emailRequired}
          />
        )}

        {tab === "senha" && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="mb-1 text-lg font-semibold text-slate-900 dark:text-white">Trocar senha</h2>
            <p className="mb-5 text-xs text-slate-400 dark:text-zinc-500">
              Defina uma nova senha de acesso. Você precisará informar a senha atual para confirmar.
            </p>
            <ChangePasswordForm />
          </section>
        )}

        {tab === "notif" && (
          <NotificationsForm
            initial={{
              enabled: initial.notificationsEnabled,
              leadMinutes: initial.notificationLeadMinutes,
            }}
          />
        )}
      </div>
    </div>
  );
}

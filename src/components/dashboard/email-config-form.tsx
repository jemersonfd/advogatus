"use client";

import type { EmailConfig } from "@prisma/client";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import type { EmailConfigState } from "@/app/actions/email-config";

type Company = { id: string; name: string };

type Props = {
  companies: Company[];
  selectedCompanyId: string | null;
  initial: EmailConfig | null;
  saveAction: (
    prev: EmailConfigState | undefined,
    formData: FormData
  ) => Promise<EmailConfigState>;
  canSelectCompany?: boolean;
};

export function EmailConfigForm({ companies, selectedCompanyId, initial, saveAction, canSelectCompany = true }: Props) {
  const router = useRouter();
  const [provider, setProvider] = useState(initial?.provider ?? "SMTP");
  const [state, formAction, pending] = useActionState(saveAction, undefined as EmailConfigState | undefined);

  function handleCompanyChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const id = e.target.value;
    router.push(`/dashboard/configuracoes/email?companyId=${id}`);
  }

  const currentCompany = companies.find((c) => c.id === selectedCompanyId);

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <label className="block text-sm font-medium text-slate-900 dark:text-white mb-1">
          Empresa
        </label>
        {canSelectCompany ? (
          <select
            value={selectedCompanyId ?? ""}
            onChange={handleCompanyChange}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        ) : (
          <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-zinc-100">
            {currentCompany?.name ?? "—"}
          </p>
        )}
      </div>

      {selectedCompanyId && (
        <form action={formAction} className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <input type="hidden" name="companyId" value={selectedCompanyId} />

          {state?.error && (
            <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/50 dark:text-red-200">
              {state.error}
            </p>
          )}
          {state?.success && (
            <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
              Configuração salva.
            </p>
          )}

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-slate-900 dark:text-white">Provedor</legend>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="providerChoice"
                checked={provider === "SMTP"}
                onChange={() => setProvider("SMTP")}
              />
              SMTP padrão
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="providerChoice"
                checked={provider === "GMAIL_OAUTH"}
                onChange={() => setProvider("GMAIL_OAUTH")}
              />
              Gmail (OAuth2)
            </label>
          </fieldset>

          <input type="hidden" name="provider" value={provider} />

          {provider === "SMTP" && (
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium">Host</label>
                <input
                  name="smtpHost"
                  defaultValue={initial?.smtpHost ?? ""}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium">Porta</label>
                <input
                  name="smtpPort"
                  type="number"
                  defaultValue={initial?.smtpPort ?? 587}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium">TLS/SSL</label>
                <label className="mt-2 flex items-center gap-2 text-sm">
                  <input type="checkbox" name="smtpSecure" defaultChecked={initial?.smtpSecure ?? true} />
                  Conexão segura
                </label>
              </div>
              <div>
                <label className="block text-sm font-medium">Usuário</label>
                <input
                  name="smtpUser"
                  defaultValue={initial?.smtpUser ?? ""}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium">Senha (deixe em branco para manter)</label>
                <input
                  name="smtpPassword"
                  type="password"
                  autoComplete="new-password"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium">E-mail remetente (From)</label>
                <input
                  name="fromEmail"
                  type="email"
                  defaultValue={initial?.fromEmail ?? ""}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
                />
              </div>
            </div>
          )}

          {provider === "GMAIL_OAUTH" && (
            <div className="mt-6 grid gap-4">
              <div>
                <label className="block text-sm font-medium">Client ID (Google Cloud)</label>
                <input
                  name="gmailClientId"
                  defaultValue={initial?.gmailClientId ?? ""}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium">Client Secret</label>
                <input
                  name="gmailClientSecret"
                  type="password"
                  defaultValue={initial?.gmailClientSecret ?? ""}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium">Refresh token (opcional)</label>
                <input
                  name="gmailRefreshToken"
                  defaultValue={initial?.gmailRefreshToken ?? ""}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium">E-mail remetente (From)</label>
                <input
                  name="fromEmail"
                  type="email"
                  defaultValue={initial?.fromEmail ?? ""}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950 dark:text-white"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={pending}
            className="mt-8 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60 dark:bg-white dark:text-zinc-900"
          >
            {pending ? "Salvando…" : "Salvar configuração"}
          </button>
        </form>
      )}
    </div>
  );
}

"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import type { ProviderKeyState, SetDefaultState } from "@/app/actions/data-providers";

type Company = { id: string; name: string };

type Props = {
  companies: Company[];
  selectedCompanyId: string | null;
  canSelectCompany: boolean;
  defaultDataProvider: string;
  maskedDatajudKey: string | null;
  maskedJuditKey: string | null;
  fallbackDatajudEnv: boolean;
  saveDatajudAction: (prev: ProviderKeyState | undefined, fd: FormData) => Promise<ProviderKeyState>;
  saveJuditAction: (prev: ProviderKeyState | undefined, fd: FormData) => Promise<ProviderKeyState>;
  setDefaultAction: (prev: SetDefaultState | undefined, fd: FormData) => Promise<SetDefaultState>;
};

/* ─── shared field styles ─── */
const inputCls =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100";
const labelCls =
  "block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400";
const btnPrimary =
  "rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-60";
const btnGhost =
  "rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800";

/* ─── credential key form ─── */
function KeyForm({
  companyId,
  masked,
  label,
  placeholder,
  hint,
  saveAction,
  onSaved,
}: {
  companyId: string;
  masked: string | null;
  label: string;
  placeholder: string;
  hint?: string;
  saveAction: (prev: ProviderKeyState | undefined, fd: FormData) => Promise<ProviderKeyState>;
  onSaved?: () => void;
}) {
  const [state, formAction, pending] = useActionState(saveAction, undefined);
  const [showField, setShowField] = useState(!masked);

  if (state?.success && onSaved) onSaved();

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="companyId" value={companyId} />

      <div>
        <label className={labelCls}>Credencial atual</label>
        {masked ? (
          <div className="mt-1 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-mono text-slate-700 dark:border-zinc-700 dark:bg-zinc-800/40 dark:text-zinc-200">
            <span>{masked}</span>
            {!showField && (
              <button type="button" onClick={() => setShowField(true)} className="text-xs font-semibold text-brand hover:underline">
                Alterar
              </button>
            )}
          </div>
        ) : (
          <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">Nenhuma credencial salva.</p>
        )}
      </div>

      {showField && (
        <div>
          <label className={labelCls}>{label}</label>
          <input
            name="apiKey"
            type="password"
            autoComplete="off"
            placeholder={placeholder}
            className={inputCls}
          />
          {hint && <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">{hint}</p>}
        </div>
      )}

      {state?.error && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
          {state.error}
        </p>
      )}
      {state?.success && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          Credencial salva com sucesso.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {showField && (
          <button type="submit" name="action" value="save" disabled={pending} className={btnPrimary}>
            {pending ? "Salvando…" : "Salvar"}
          </button>
        )}
        {masked && (
          <button type="submit" name="action" value="clear" disabled={pending} className={btnGhost}>
            Remover
          </button>
        )}
      </div>
    </form>
  );
}

/* ─── "set as default" form ─── */
function SetDefaultForm({
  companyId,
  provider,
  isDefault,
  setDefaultAction,
}: {
  companyId: string;
  provider: string;
  isDefault: boolean;
  setDefaultAction: (prev: SetDefaultState | undefined, fd: FormData) => Promise<SetDefaultState>;
}) {
  const [, formAction, pending] = useActionState(setDefaultAction, undefined);
  if (isDefault) return null;
  return (
    <form action={formAction}>
      <input type="hidden" name="companyId" value={companyId} />
      <input type="hidden" name="provider" value={provider} />
      <button type="submit" disabled={pending} className="text-xs font-semibold text-brand hover:underline disabled:opacity-60">
        {pending ? "Definindo…" : "Definir como padrão"}
      </button>
    </form>
  );
}

/* ─── provider definition list ─── */
type ProviderDef = {
  id: string;
  name: string;
  description: string;
  docsUrl: string;
  docsLabel: string;
  statusNote: string | null;
};

const PROVIDERS: ProviderDef[] = [
  {
    id: "DATAJUD",
    name: "DataJud — CNJ",
    description:
      "API Pública do Conselho Nacional de Justiça. Permite buscar movimentações processuais de todos os tribunais cadastrados no Painel de Pesquisa. A chave é pública e gratuita.",
    docsUrl: "https://datajud-wiki.cnj.jus.br/api-publica/acesso",
    docsLabel: "datajud-wiki.cnj.jus.br",
    statusNote: null,
  },
  {
    id: "JUDIT",
    name: "Judit",
    description:
      "Plataforma nacional de dados jurídicos. Oferece busca processual unificada, monitoramento e analytics sobre processos de múltiplos tribunais via API REST com cobertura ampliada.",
    docsUrl: "https://docs.judit.io/introduction/introduction",
    docsLabel: "docs.judit.io",
    statusNote: "Requer contrato ativo com a Judit",
  },
];

/* ─── individual provider card ─── */
function ProviderRow({
  def,
  companyId,
  isDefault,
  masked,
  fallbackDatajudEnv,
  saveAction,
  setDefaultAction,
}: {
  def: ProviderDef;
  companyId: string;
  isDefault: boolean;
  masked: string | null;
  fallbackDatajudEnv: boolean;
  saveAction: (prev: ProviderKeyState | undefined, fd: FormData) => Promise<ProviderKeyState>;
  setDefaultAction: (prev: SetDefaultState | undefined, fd: FormData) => Promise<SetDefaultState>;
}) {
  const [open, setOpen] = useState(false);

  const isConfigured = !!masked || (def.id === "DATAJUD" && fallbackDatajudEnv);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      {/* header row — always visible */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-4 p-5 text-left transition hover:bg-slate-50 dark:hover:bg-zinc-800/50"
      >
        {/* icon placeholder */}
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
          <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth={1.6}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 3a9 9 0 1 0 0 18A9 9 0 0 0 12 3zm0 0v18M3 12h18" />
          </svg>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-slate-900 dark:text-white">{def.name}</span>
            {isDefault && (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2 py-0.5 text-xs font-semibold text-brand dark:bg-brand/20">
                <span className="h-1.5 w-1.5 rounded-full bg-brand" />
                Padrão
              </span>
            )}
            {def.statusNote && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-400">
                {def.statusNote}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400 line-clamp-1">{def.description}</p>
        </div>

        {/* status dot */}
        <div className="shrink-0 flex items-center gap-2">
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
            isConfigured
              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
              : "bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400"
          }`}>
            <span className={`h-1.5 w-1.5 rounded-full ${isConfigured ? "bg-emerald-500" : "bg-slate-400 dark:bg-zinc-500"}`} />
            {isConfigured ? "Configurado" : "Não configurado"}
          </span>
          {/* chevron */}
          <svg viewBox="0 0 20 20" fill="currentColor" className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}>
            <path fillRule="evenodd" d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
          </svg>
        </div>
      </button>

      {/* expanded details */}
      {open && (
        <div className="border-t border-slate-100 px-5 py-5 space-y-5 dark:border-zinc-800">
          {/* description + docs */}
          <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-zinc-800/60 dark:text-zinc-300 space-y-1.5">
            <p>{def.description}</p>
            <p>
              <strong>Documentação:</strong>{" "}
              <a href={def.docsUrl} target="_blank" rel="noreferrer" className="text-brand underline">
                {def.docsLabel}
              </a>
            </p>
            {def.id === "DATAJUD" && (
              <p>
                Status do servidor:{" "}
                {fallbackDatajudEnv ? (
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">chave padrão disponível no servidor</span>
                ) : (
                  <span className="font-medium text-amber-700 dark:text-amber-400">sem chave padrão no servidor</span>
                )}
              </p>
            )}
            {def.id === "JUDIT" && (
              <p>
                <strong>Autenticação:</strong> Bearer token obtido no painel Judit após ativar o plano. Envie o token completo no campo abaixo — ele será cifrado com AES-256-GCM antes do armazenamento.
              </p>
            )}
          </div>

          {/* key form */}
          <KeyForm
            companyId={companyId}
            masked={masked}
            label={def.id === "DATAJUD" ? "Nova chave da API DataJud" : "Bearer token da API Judit"}
            placeholder={def.id === "DATAJUD" ? "Cole aqui a chave pública do CNJ" : "Cole aqui o Bearer token obtido no painel Judit"}
            hint={
              def.id === "DATAJUD"
                ? 'A chave costuma vir no formato base64. Pode colar com ou sem o prefixo "APIKey ".'
                : "O token começa geralmente com \"eyJ…\" ou é uma string aleatória longa."
            }
            saveAction={saveAction}
          />

          {/* set as default */}
          {!isDefault && (
            <div className="pt-1 border-t border-slate-100 dark:border-zinc-800">
              <p className="mb-2 text-xs text-slate-500 dark:text-zinc-400">
                Este provedor ainda não é o padrão. Ao definir como padrão, novas buscas processuais usarão a API do <strong>{def.name}</strong>.
              </p>
              <SetDefaultForm
                companyId={companyId}
                provider={def.id}
                isDefault={isDefault}
                setDefaultAction={setDefaultAction}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ─── main manager ─── */
export function ProvedoresManager({
  companies,
  selectedCompanyId,
  canSelectCompany,
  defaultDataProvider,
  maskedDatajudKey,
  maskedJuditKey,
  fallbackDatajudEnv,
  saveDatajudAction,
  saveJuditAction,
  setDefaultAction,
}: Props) {
  const router = useRouter();

  const companyId = selectedCompanyId ?? "";

  const maskedByProvider: Record<string, string | null> = {
    DATAJUD: maskedDatajudKey,
    JUDIT: maskedJuditKey,
  };

  const actionByProvider: Record<string, (prev: ProviderKeyState | undefined, fd: FormData) => Promise<ProviderKeyState>> = {
    DATAJUD: saveDatajudAction,
    JUDIT: saveJuditAction,
  };

  return (
    <div className="space-y-4">
      {/* company selector (admin only) */}
      {canSelectCompany && companies.length > 1 && (
        <div>
          <label className={labelCls}>Escritório</label>
          <select
            defaultValue={selectedCompanyId ?? ""}
            onChange={(e) => router.push(`/dashboard/configuracoes/provedores?companyId=${e.target.value}`)}
            className={inputCls}
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
      )}

      {!companyId ? (
        <p className="text-sm text-slate-500">Selecione um escritório acima.</p>
      ) : (
        <>
          {PROVIDERS.map((def) => (
            <ProviderRow
              key={def.id}
              def={def}
              companyId={companyId}
              isDefault={defaultDataProvider === def.id}
              masked={maskedByProvider[def.id] ?? null}
              fallbackDatajudEnv={fallbackDatajudEnv}
              saveAction={actionByProvider[def.id]}
              setDefaultAction={setDefaultAction}
            />
          ))}
        </>
      )}
    </div>
  );
}

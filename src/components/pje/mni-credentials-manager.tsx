"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  saveMniCredential,
  removeMniCredential,
  type MniCredentialState,
} from "@/app/actions/mni";
import {
  MNI_TRIBUNAIS,
  MNI_AUTH_LABELS,
  DEFAULT_MNI_ENDPOINT,
  type MniAuthType,
} from "@/lib/mni";

export type MniCredentialItem = {
  id: string;
  tribunalAlias: string;
  tribunalLabel: string;
  authType: string;
  endpointUrl: string | null;
  username: string | null;
  certFileName: string | null;
  certFingerprint: string | null;
  certValidUntil: string | null;
  status: string;
  lastCheckedAt: string | null;
  lastError: string | null;
  hasPassword: boolean;
};

type Props = {
  companyId: string;
  canSelectCompany?: boolean;
  credentials: MniCredentialItem[];
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Aguardando handshake",
  CONFIGURED: "Operacional",
  INVALID: "Credencial inválida",
};

const STATUS_COLORS: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-700",
  CONFIGURED: "bg-emerald-50 text-emerald-700",
  INVALID: "bg-rose-50 text-rose-700",
};

export function MniCredentialsManager({ companyId, credentials }: Props) {
  const router = useRouter();
  const [openForm, setOpenForm] = useState(false);
  const [editing, setEditing] = useState<MniCredentialItem | null>(null);

  function handleNew() {
    setEditing(null);
    setOpenForm(true);
  }

  function handleEdit(c: MniCredentialItem) {
    setEditing(c);
    setOpenForm(true);
  }

  function handleClose() {
    setOpenForm(false);
    setEditing(null);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {credentials.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center dark:border-zinc-700 dark:bg-zinc-800/40">
          <p className="text-sm text-slate-600 dark:text-zinc-300">
            Nenhuma credencial MNI cadastrada para este escritório.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            Cadastre uma credencial por tribunal para habilitar consulta autenticada,
            peticionamento e juntada de documentos pelos processos.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-zinc-800 dark:border-zinc-700">
          {credentials.map((c) => (
            <li key={c.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {c.tribunalLabel}
                  </p>
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_COLORS[c.status] ?? "bg-slate-100 text-slate-600"}`}
                  >
                    {STATUS_LABELS[c.status] ?? c.status}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                  {MNI_AUTH_LABELS[c.authType as MniAuthType] ?? c.authType}
                  {c.username ? ` · ${c.username}` : ""}
                  {c.certFileName ? ` · ${c.certFileName}` : ""}
                  {c.certValidUntil
                    ? ` · validade ${new Date(c.certValidUntil).toLocaleDateString("pt-BR")}`
                    : ""}
                </p>
                {c.lastError && (
                  <p className="mt-0.5 text-xs text-rose-600">Última falha: {c.lastError}</p>
                )}
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => handleEdit(c)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Editar
                </button>
                <form action={removeMniCredential}>
                  <input type="hidden" name="id" value={c.id} />
                  <button
                    type="submit"
                    className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                    onClick={(e) => {
                      if (!confirm(`Remover credencial MNI de ${c.tribunalLabel}?`)) e.preventDefault();
                    }}
                  >
                    Remover
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div>
        <button
          type="button"
          onClick={handleNew}
          className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
        >
          Nova credencial MNI
        </button>
      </div>

      {openForm && (
        <CredentialFormModal
          companyId={companyId}
          editing={editing}
          existingAliases={credentials.map((c) => c.tribunalAlias)}
          onClose={handleClose}
        />
      )}
    </div>
  );
}

function CredentialFormModal({
  companyId,
  editing,
  existingAliases,
  onClose,
}: {
  companyId: string;
  editing: MniCredentialItem | null;
  existingAliases: string[];
  onClose: () => void;
}) {
  const [state, formAction, pending] = useActionState(
    saveMniCredential,
    undefined as MniCredentialState | undefined
  );
  const [authType, setAuthType] = useState<MniAuthType>(
    (editing?.authType as MniAuthType | undefined) ?? "CERT_A1"
  );
  const [tribunalAlias, setTribunalAlias] = useState<string>(
    editing?.tribunalAlias ?? ""
  );

  const availableTribunais = editing
    ? MNI_TRIBUNAIS
    : MNI_TRIBUNAIS.filter((t) => !existingAliases.includes(t.alias));

  const defaultEndpoint = tribunalAlias ? DEFAULT_MNI_ENDPOINT[tribunalAlias] : undefined;

  useEffect(() => {
    if (state?.success) {
      const t = setTimeout(onClose, 200);
      return () => clearTimeout(t);
    }
  }, [state?.success, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-xl dark:bg-zinc-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3 dark:border-zinc-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {editing ? `Editar credencial — ${editing.tribunalLabel}` : "Nova credencial MNI"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 dark:hover:bg-zinc-800"
            aria-label="Fechar"
          >
            ✕
          </button>
        </div>

        <form action={formAction} className="space-y-4 p-5">
          <input type="hidden" name="companyId" value={companyId} />

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
              Tribunal
            </label>
            {editing ? (
              <>
                <input type="hidden" name="tribunalAlias" value={editing.tribunalAlias} />
                <p className="mt-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700 dark:border-zinc-700 dark:bg-zinc-800/40 dark:text-zinc-200">
                  {editing.tribunalLabel}
                </p>
              </>
            ) : (
              <select
                name="tribunalAlias"
                required
                value={tribunalAlias}
                onChange={(e) => setTribunalAlias(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                <option value="">Selecione…</option>
                {Array.from(new Set(availableTribunais.map((t) => t.segmento))).map((seg) => (
                  <optgroup key={seg} label={seg}>
                    {availableTribunais
                      .filter((t) => t.segmento === seg)
                      .map((t) => (
                        <option key={t.alias} value={t.alias}>
                          {t.label}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
              Tipo de autenticação
            </label>
            <select
              name="authType"
              value={authType}
              onChange={(e) => setAuthType(e.target.value as MniAuthType)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              <option value="CERT_A1">Certificado ICP-Brasil (A1 / .pfx)</option>
              <option value="USER_PASS">Login PJe (usuário e senha)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
              Endpoint WSDL{" "}
              <span className="font-normal normal-case text-slate-400">(opcional, padrão sugerido)</span>
            </label>
            <input
              type="url"
              name="endpointUrl"
              defaultValue={editing?.endpointUrl ?? defaultEndpoint ?? ""}
              placeholder="https://pje.tjxx.jus.br/pje/intercomunicacao?wsdl"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          {authType === "USER_PASS" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                  Usuário PJe
                </label>
                <input
                  type="text"
                  name="username"
                  defaultValue={editing?.username ?? ""}
                  placeholder="CPF ou login do PJe"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                  Senha {editing?.hasPassword && <span className="font-normal normal-case text-slate-400">(deixar em branco mantém atual)</span>}
                </label>
                <input
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                    Nome do arquivo do certificado
                  </label>
                  <input
                    type="text"
                    name="certFileName"
                    defaultValue={editing?.certFileName ?? ""}
                    placeholder="ex.: maria-advogada-A1.pfx"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                    Validade do certificado
                  </label>
                  <input
                    type="date"
                    name="certValidUntil"
                    defaultValue={editing?.certValidUntil ? editing.certValidUntil.slice(0, 10) : ""}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                    Fingerprint SHA-256{" "}
                    <span className="font-normal normal-case text-slate-400">(opcional)</span>
                  </label>
                  <input
                    type="text"
                    name="certFingerprint"
                    defaultValue={editing?.certFingerprint ?? ""}
                    placeholder="AA:BB:CC:..."
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-mono text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                    Senha do certificado{" "}
                    {editing?.hasPassword && (
                      <span className="font-normal normal-case text-slate-400">(em branco mantém atual)</span>
                    )}
                  </label>
                  <input
                    type="password"
                    name="password"
                    autoComplete="new-password"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-zinc-800/40 dark:text-zinc-400">
                Por segurança, o conteúdo do arquivo .pfx <strong>não é armazenado</strong> em nosso
                banco — somente os metadados acima e a senha cifrada (AES-256-GCM). O upload do
                certificado físico é feito diretamente no agente de homologação MNI durante a
                ativação da integração para o seu escritório.
              </p>
            </>
          )}

          {state?.error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{state.error}</p>
          )}
          {state?.success && (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              Credencial salva.
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={pending}
              className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-60"
            >
              {pending ? "Salvando…" : "Salvar credencial"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

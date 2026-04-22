"use client";

import { changeMyPassword } from "@/app/actions/users";
import { useState } from "react";

export function ChangePasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);

  async function handleSubmit(formData: FormData) {
    setError(null);
    setSuccess(false);
    const newPassword = String(formData.get("newPassword") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    if (newPassword !== confirmPassword) {
      setError("A confirmação não confere com a nova senha");
      return;
    }
    setPending(true);
    try {
      await changeMyPassword(formData);
      setSuccess(true);
      const form = document.getElementById("change-pw-form") as HTMLFormElement | null;
      form?.reset();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao alterar a senha");
    } finally {
      setPending(false);
    }
  }

  return (
    <form id="change-pw-form" action={handleSubmit} className="grid gap-4">
      <Field label="Senha atual" name="currentPassword" />
      <Field label="Nova senha" name="newPassword" minLength={6} hint="Mínimo de 6 caracteres" />
      <Field label="Confirme a nova senha" name="confirmPassword" minLength={6} />

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Senha alterada com sucesso.
        </div>
      )}

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={pending}
          className="flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Salvando..." : "Salvar nova senha"}
        </button>
      </div>
    </form>
  );
}

function Field({ label, name, minLength, hint }: { label: string; name: string; minLength?: number; hint?: string }) {
  return (
    <div>
      <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</label>
      <input
        type="password"
        name={name}
        required
        minLength={minLength}
        autoComplete="new-password"
        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/10"
      />
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

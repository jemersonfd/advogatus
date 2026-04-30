"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { updateMyProfile } from "@/app/actions/users";

type Initial = {
  name: string;
  username: string;
  email: string | null;
  phone: string | null;
  oab: string | null;
  avatarUrl: string | null;
};

export function ProfileForm({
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
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Avatar state ──
  const [savedAvatarUrl, setSavedAvatarUrl] = useState<string | null>(initial.avatarUrl);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(initial.avatarUrl);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarSaved, setAvatarSaved] = useState(false);

  // ── Dados pessoais state ──
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setAvatarError(null);
    setAvatarSaved(false);
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setAvatarError("Selecione um arquivo de imagem (PNG, JPG, etc.).");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setAvatarError("A imagem deve ter no máximo 10 MB.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (previewUrl && previewUrl.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    setPendingFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleAvatarSave() {
    if (!pendingFile) return;
    setAvatarError(null);
    setAvatarSaved(false);
    setAvatarUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", pendingFile);
      const res = await fetch("/api/account/avatar", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setAvatarError(json.error ?? `Erro ${res.status} ao salvar foto.`);
      } else {
        setSavedAvatarUrl(json.avatarUrl);
        setPendingFile(null);
        setAvatarSaved(true);
        router.refresh();
      }
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : "Erro de rede ao salvar foto.");
    } finally {
      setAvatarUploading(false);
    }
  }

  async function handleAvatarRemove() {
    setAvatarError(null);
    setAvatarSaved(false);
    setAvatarUploading(true);
    try {
      const fd = new FormData();
      fd.append("action", "remove");
      const res = await fetch("/api/account/avatar", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setAvatarError(json.error ?? `Erro ${res.status} ao remover foto.`);
      } else {
        setSavedAvatarUrl(null);
        setPendingFile(null);
        if (previewUrl && previewUrl.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
        setAvatarSaved(true);
        if (fileInputRef.current) fileInputRef.current.value = "";
        router.refresh();
      }
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : "Erro de rede ao remover foto.");
    } finally {
      setAvatarUploading(false);
    }
  }

  function handleAvatarCancel() {
    setAvatarError(null);
    setAvatarSaved(false);
    if (previewUrl && previewUrl.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    setPendingFile(null);
    setPreviewUrl(savedAvatarUrl);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleProfileSubmit(formData: FormData) {
    setProfileError(null);
    setProfileSaved(false);
    setSavingProfile(true);
    try {
      await updateMyProfile(formData);
      setProfileSaved(true);
      router.refresh();
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Erro ao salvar perfil.");
    } finally {
      setSavingProfile(false);
    }
  }

  const initials = (initial.name ?? "?")
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  const hasPendingFile = pendingFile !== null;
  const hasAvatar = previewUrl !== null;

  return (
    <div className="space-y-6">
      {/* ── Foto + identificação ── */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="mb-1 text-lg font-semibold text-slate-900 dark:text-white">Foto de perfil</h2>
        <p className="mb-5 text-xs text-slate-400 dark:text-zinc-500">
          PNG ou JPG. Máx. 10 MB. Aparece no menu superior e ao lado do seu nome.
        </p>

        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-100 text-2xl font-bold text-brand dark:bg-brand-500/15 dark:text-brand-300">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewUrl} alt="Foto de perfil" className="h-full w-full object-cover" />
            ) : (
              initials || "?"
            )}
          </div>

          <div className="flex flex-1 flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800">
                <UploadIcon />
                {hasAvatar ? "Trocar foto" : "Enviar foto"}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileChange}
                  disabled={avatarUploading}
                />
              </label>

              {hasPendingFile && (
                <>
                  <button
                    type="button"
                    onClick={handleAvatarSave}
                    disabled={avatarUploading}
                    className="inline-flex items-center gap-2 rounded-xl bg-brand px-3 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
                  >
                    {avatarUploading ? "Salvando..." : "Salvar foto"}
                  </button>
                  <button
                    type="button"
                    onClick={handleAvatarCancel}
                    disabled={avatarUploading}
                    className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-500 transition hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  >
                    Cancelar
                  </button>
                </>
              )}

              {!hasPendingFile && savedAvatarUrl && (
                <button
                  type="button"
                  onClick={handleAvatarRemove}
                  disabled={avatarUploading}
                  className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                >
                  Remover foto
                </button>
              )}
            </div>

            {avatarError && (
              <p className="text-xs text-red-600 dark:text-red-400">{avatarError}</p>
            )}
            {avatarSaved && !avatarError && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400">Foto atualizada com sucesso.</p>
            )}

            <div className="mt-1 text-sm">
              <p className="font-semibold text-slate-900 dark:text-white">{initial.name}</p>
              <p className="text-xs text-slate-500 dark:text-zinc-400">@{initial.username} · {roleLabel}</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Dados pessoais ── */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="mb-1 text-lg font-semibold text-slate-900 dark:text-white">Dados pessoais</h2>
        <p className="mb-5 text-xs text-slate-400 dark:text-zinc-500">
          Estas informações aparecem em compromissos, processos e comunicações.
        </p>

        <form action={handleProfileSubmit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome completo" name="name" defaultValue={initial.name} required />
          <Field label={`E-mail${emailRequired ? "" : " (opcional)"}`} name="email" type="email" defaultValue={initial.email ?? ""} required={emailRequired} />
          <Field label="Telefone (opcional)" name="phone" defaultValue={initial.phone ?? ""} />
          {showOab && <Field label="OAB (opcional)" name="oab" defaultValue={initial.oab ?? ""} />}

          {profileError && (
            <div className="sm:col-span-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              {profileError}
            </div>
          )}
          {profileSaved && !profileError && (
            <div className="sm:col-span-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              Dados salvos com sucesso.
            </div>
          )}

          <div className="sm:col-span-2 flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
            >
              {savingProfile ? "Salvando..." : "Salvar alterações"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function Field({
  label,
  name,
  type = "text",
  defaultValue,
  required,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-zinc-400">
        {label}
      </span>
      <input
        name={name}
        type={type}
        defaultValue={defaultValue}
        required={required}
        className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
      />
    </label>
  );
}

function UploadIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 16V4" />
      <path d="m6 10 6-6 6 6" />
      <path d="M5 20h14" />
    </svg>
  );
}

"use client";

import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

type LoginFormProps = {
  brandColor?: string;
  tenantToken: string;
};

export function LoginForm({ brandColor, tenantToken }: LoginFormProps) {
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") ?? "/dashboard";
  const urlError = searchParams.get("error");
  const [error, setError] = useState<string | null>(
    urlError ? "Login/e-mail ou senha incorretos." : null
  );
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const form = new FormData(e.currentTarget);
    const login = String(form.get("login") ?? "");
    const password = String(form.get("password") ?? "");

    let res: { ok?: boolean; error?: string | null } | undefined;
    try {
      res = await signIn("credentials", {
        login,
        password,
        tenantToken,
        redirect: false,
        callbackUrl,
      });
    } catch {
      setPending(false);
      setError("Erro de conexão. Tente novamente.");
      return;
    }

    setPending(false);

    if (!res || res.error) {
      setError("Login/e-mail ou senha incorretos.");
      return;
    }

    if (res.ok) {
      window.location.href = callbackUrl;
    } else {
      setError("Login/e-mail ou senha incorretos.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      )}
      <div>
        <label htmlFor="login" className="block text-sm font-medium text-slate-700">
          Login ou e-mail
        </label>
        <input
          id="login"
          name="login"
          type="text"
          required
          autoComplete="username"
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600"
        />
      </div>
      <div>
        <label htmlFor="password" className="block text-sm font-medium text-slate-700">
          Senha
        </label>
        <div className="relative mt-1">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            required
            minLength={6}
            autoComplete="current-password"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-10 text-slate-900 shadow-sm focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute inset-y-0 right-0 inline-flex items-center px-3 text-slate-500 hover:text-slate-700"
            aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
            title={showPassword ? "Ocultar senha" : "Mostrar senha"}
          >
            {showPassword ? (
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 3l18 18" />
                <path d="M10.6 10.6a2 2 0 1 0 2.8 2.8" />
                <path d="M9.9 5.2A10.6 10.6 0 0 1 12 5c5 0 9.3 3.1 11 7-0.7 1.6-1.8 3-3.2 4.1" />
                <path d="M6.2 6.2A12.4 12.4 0 0 0 1 12c1.7 3.9 6 7 11 7 1.8 0 3.4-.4 4.9-1.1" />
              </svg>
            ) : (
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12Z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        </div>
      </div>
      <button
        type="submit"
        disabled={pending}
        className="mt-2 rounded-lg bg-brand-700 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-800 disabled:opacity-60"
        style={
          brandColor
            ? { backgroundColor: brandColor, color: "#fff" }
            : undefined
        }
      >
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}

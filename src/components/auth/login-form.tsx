"use client";

import { useSearchParams } from "next/navigation";
import { useActionState, useState } from "react";
import {
  loginAction,
  testAdminLoginAction,
  type LoginState,
} from "@/app/actions/auth";

type LoginFormProps = {
  brandColor?: string;
  tenantToken: string;
  showTestAdminLogin?: boolean;
};

export function LoginForm({
  brandColor,
  tenantToken,
  showTestAdminLogin = false,
}: LoginFormProps) {
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") ?? "/dashboard";
  const urlError = searchParams.get("error");
  const [state, formAction, pending] = useActionState(
    loginAction,
    undefined as LoginState | undefined
  );
  const [showPassword, setShowPassword] = useState(false);
  const error = state?.error ?? (urlError ? "Login/e-mail ou senha incorretos." : null);

  return (
    <>
      <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="tenantToken" value={tenantToken} />
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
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
      {showTestAdminLogin && (
        <form
          action={testAdminLoginAction}
          className="mt-4 space-y-2 border-t border-slate-200 pt-4 dark:border-zinc-700"
        >
          <input type="hidden" name="callbackUrl" value={callbackUrl} />
          <button
            type="submit"
            className="w-full rounded-lg border border-amber-300 bg-amber-50 py-2.5 text-sm font-medium text-amber-900 shadow-sm transition-colors hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-300 dark:hover:bg-amber-950/50"
          >
            Entrar como admin (testes)
          </button>
          <p className="text-center text-xs text-slate-500 dark:text-zinc-400">
            Atalho disponível somente neste ambiente de testes.
          </p>
        </form>
      )}
    </>
  );
}

import Link from "next/link";
import { Suspense } from "react";
import { LegalFooter } from "@/components/marketing/legal-footer";
import { LoginForm } from "@/components/auth/login-form";
import { signTenantToken } from "@/lib/tenant-token";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const tenantToken = await signTenantToken("");
  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-zinc-950">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-12">
        <Link href="/" className="mb-8 text-center text-lg font-semibold text-slate-900 dark:text-white">
          Jurídico Online
        </Link>
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">Entrar</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Use seu e-mail e senha para acessar o painel.
          </p>
          <div className="mt-6">
            <Suspense fallback={<p className="text-sm text-slate-500">Carregando…</p>}>
              <LoginForm
                tenantToken={tenantToken}
                showTestAdminLogin={process.env.NODE_ENV !== "production"}
              />
            </Suspense>
          </div>
          <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
            Não tem conta?{" "}
            <Link href="/cadastro" className="font-medium text-slate-900 underline dark:text-white">
              Cadastre-se
            </Link>
          </p>
        </div>
      </div>
      <LegalFooter />
    </div>
  );
}

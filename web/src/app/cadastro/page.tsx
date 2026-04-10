import Link from "next/link";
import { LegalFooter } from "@/components/marketing/legal-footer";
import { RegisterForm } from "@/components/auth/register-form";

export default function CadastroPage() {
  return (
    <div className="flex min-h-screen flex-col bg-brand-50 dark:bg-zinc-950">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-12">
        <Link href="/" className="mb-8 text-center text-lg font-semibold text-slate-900 dark:text-white">
          Advocatus
        </Link>
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">Criar conta</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Cadastro para advogados e colaboradores. O administrador pode vincular você ao escritório depois.
          </p>
          <div className="mt-6">
            <RegisterForm />
          </div>
          <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
            Já tem conta?{" "}
            <Link href="/login" className="font-medium text-slate-900 underline dark:text-white">
              Entrar
            </Link>
          </p>
        </div>
      </div>
      <LegalFooter />
    </div>
  );
}

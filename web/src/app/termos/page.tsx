import Link from "next/link";
import { LegalFooter } from "@/components/marketing/legal-footer";

export default function TermosPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-zinc-950">
      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-12">
        <Link href="/" className="text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400">
          ← Voltar
        </Link>
        <h1 className="mt-6 text-3xl font-semibold text-slate-900 dark:text-white">Termos de Uso</h1>
        <div className="prose prose-slate mt-8 max-w-none dark:prose-invert">
          <p>
            Este é um texto placeholder para os Termos de Uso da plataforma. Substitua pelo documento jurídico
            definitivo do seu produto, incluindo condições de uso, limitações de responsabilidade e regras de
            conta.
          </p>
          <p>
            O uso do sistema implica aceite destes termos e da Política de Privacidade em conformidade com a
            LGPD.
          </p>
        </div>
      </div>
      <LegalFooter />
    </div>
  );
}

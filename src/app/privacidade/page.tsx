import Link from "next/link";
import { LegalFooter } from "@/components/marketing/legal-footer";

export default function PrivacidadePage() {
  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-zinc-950">
      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-12">
        <Link href="/" className="text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400">
          ← Voltar
        </Link>
        <h1 className="mt-6 text-3xl font-semibold text-slate-900 dark:text-white">
          Política de Privacidade (LGPD)
        </h1>
        <div className="prose prose-slate mt-8 max-w-none dark:prose-invert">
          <p>
            Este é um texto placeholder para a Política de Privacidade. Descreva aqui as bases legais, finalidades
            do tratamento, direitos dos titulares, encarregado (DPO), prazos de retenção e medidas de segurança,
            em conformidade com a Lei 13.709/2018 (LGPD).
          </p>
          <p>
            Dados pessoais são tratados com finalidades específicas e medidas técnicas e organizacionais adequadas.
          </p>
        </div>
      </div>
      <LegalFooter />
    </div>
  );
}

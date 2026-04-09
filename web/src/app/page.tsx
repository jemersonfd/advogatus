import Link from "next/link";
import { LegalFooter } from "@/components/marketing/legal-footer";

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-slate-50 to-white dark:from-zinc-950 dark:to-zinc-900">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-6">
        <span className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
          Advocatus
        </span>
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Entrar
          </Link>
          <Link
            href="/cadastro"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            Criar conta
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-16 px-4 py-12 md:py-20">
        <section className="max-w-2xl">
          <p className="mb-4 text-sm font-medium uppercase tracking-wide text-slate-600 dark:text-slate-400">
            Produtividade jurídica · LGPD
          </p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight text-slate-900 dark:text-white md:text-5xl">
            Gestão de casos com foco em produtividade, segurança de dados e conformidade.
          </h1>
          <p className="mt-6 text-lg leading-relaxed text-slate-600 dark:text-slate-300">
            Plataforma white label para escritórios de advocacia: organize processos, prazos e clientes com
            infraestrutura pensada para privacidade e alinhamento à LGPD.
          </p>
          <div className="mt-10 flex flex-wrap gap-4">
            <Link
              href="/cadastro"
              className="inline-flex rounded-xl bg-slate-900 px-6 py-3 text-base font-medium text-white shadow-sm hover:bg-slate-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              Começar agora
            </Link>
            <Link
              href="/login"
              className="inline-flex rounded-xl border border-slate-300 px-6 py-3 text-base font-medium text-slate-800 hover:bg-slate-50 dark:border-zinc-600 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              Acesso para equipe
            </Link>
          </div>
        </section>

        <section className="grid gap-8 md:grid-cols-3">
          {[
            {
              title: "Produtividade",
              body: "Visão centralizada de processos, prazos e clientes para reduzir retrabalho e perda de deadlines.",
            },
            {
              title: "Segurança de dados",
              body: "Separação por escritório (white label), controle de acesso por perfil e boas práticas de proteção.",
            },
            {
              title: "LGPD",
              body: "Fluxos de cadastro com aceite explícito de termos e política de privacidade alinhados à legislação.",
            },
          ].map((item) => (
            <article
              key={item.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/50"
            >
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{item.body}</p>
            </article>
          ))}
        </section>
      </main>

      <LegalFooter />
    </div>
  );
}

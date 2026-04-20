import Link from "next/link";

export function LegalFooter() {
  return (
    <footer className="border-t border-zinc-200 bg-zinc-50 py-8 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
      <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 px-4 sm:flex-row">
        <p>© {new Date().getFullYear()} Jurídico Online · White label para escritórios</p>
        <nav className="flex flex-wrap justify-center gap-6">
          <Link href="/termos" className="underline-offset-4 hover:underline">
            Termos de Uso
          </Link>
          <Link href="/privacidade" className="underline-offset-4 hover:underline">
            Política de Privacidade (LGPD)
          </Link>
        </nav>
      </div>
    </footer>
  );
}

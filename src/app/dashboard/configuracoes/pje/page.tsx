import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { getMaskedDatajudKey, saveDatajudKey } from "@/app/actions/pje";
import { DatajudKeyForm } from "@/components/pje/datajud-key-form";

type Props = {
  searchParams: Promise<{ companyId?: string }>;
};

export default async function PjeConfigPage({ searchParams }: Props) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const user = session.user as { id: string; role: string; companyId?: string | null };
  const isAdmin = user.role === ROLES.ADMIN;
  const isManager = user.role === ROLES.MANAGER;
  if (!isAdmin && !isManager) redirect("/dashboard");

  const { companyId: queryCompanyId } = await searchParams;

  let companies: { id: string; name: string }[] = [];
  let selectedCompanyId: string | null = null;

  if (isAdmin) {
    companies = await prisma.company.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
    selectedCompanyId =
      queryCompanyId && companies.some((c) => c.id === queryCompanyId)
        ? queryCompanyId
        : (companies[0]?.id ?? null);
  } else {
    if (!user.companyId) redirect("/dashboard");
    const company = await prisma.company.findUnique({
      where: { id: user.companyId },
      select: { id: true, name: true },
    });
    if (!company) redirect("/dashboard");
    companies = [company];
    selectedCompanyId = company.id;
  }

  const masked = selectedCompanyId
    ? await getMaskedDatajudKey(selectedCompanyId)
    : null;
  const fallbackEnv = !!process.env.DATAJUD_API_KEY_DEFAULT;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">
          Integração PJe
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
          Conecte o escritório à API Pública DataJud do CNJ para acompanhar
          movimentações automaticamente, e configure a integração futura via
          MNI (consulta autenticada com certificado ICP-Brasil).
        </p>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          DataJud — chave da API Pública
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
          Insira a chave pública divulgada pelo DPJ/CNJ. Ela é cifrada antes
          de ser salva (AES-256-GCM). Se você deixar em branco e o servidor
          tiver uma chave padrão configurada, ela será usada como fallback.
        </p>

        <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-zinc-800/60 dark:text-zinc-300">
          <p>
            <strong>Onde obter a chave?</strong>{" "}
            <a
              href="https://datajud-wiki.cnj.jus.br/api-publica/acesso"
              target="_blank"
              rel="noreferrer"
              className="text-brand underline"
            >
              datajud-wiki.cnj.jus.br/api-publica/acesso
            </a>
          </p>
          <p className="mt-1">
            A chave atual é pública e pode ser alterada pelo CNJ a qualquer
            momento. Por isso recomendamos cadastrá-la aqui para você poder
            atualizá-la sem depender do administrador da plataforma.
          </p>
          <p className="mt-2">
            Status do servidor:{" "}
            {fallbackEnv ? (
              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                chave padrão disponível
              </span>
            ) : (
              <span className="font-medium text-amber-700 dark:text-amber-400">
                sem chave padrão
              </span>
            )}
          </p>
        </div>

        <div className="mt-5">
          <DatajudKeyForm
            companies={companies}
            selectedCompanyId={selectedCompanyId}
            maskedKey={masked}
            saveAction={saveDatajudKey}
            canSelectCompany={isAdmin}
          />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Consulta autenticada (MNI / PJe)
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              A consulta processual privada via MNI exige certificado digital
              ICP-Brasil (e-CPF/e-CNPJ A1 ou A3) e autenticação SOAP em cada
              tribunal. Estamos preparando essa integração.
            </p>
          </div>
          <span
            className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
            title="Requer certificado ICP-Brasil — em desenvolvimento"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Em breve
          </span>
        </div>
      </section>
    </div>
  );
}

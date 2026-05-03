import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { getMaskedDatajudKey, saveDatajudKey } from "@/app/actions/pje";
import { DatajudKeyForm } from "@/components/pje/datajud-key-form";
import {
  MniCredentialsManager,
  type MniCredentialItem,
} from "@/components/pje/mni-credentials-manager";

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

  const credentials: MniCredentialItem[] = selectedCompanyId
    ? (
        await prisma.mniCredential.findMany({
          where: { companyId: selectedCompanyId },
          orderBy: [{ tribunalLabel: "asc" }],
        })
      ).map((c) => ({
        id: c.id,
        tribunalAlias: c.tribunalAlias,
        tribunalLabel: c.tribunalLabel,
        authType: c.authType,
        endpointUrl: c.endpointUrl,
        username: c.username,
        certFileName: c.certFileName,
        certFingerprint: c.certFingerprint,
        certValidUntil: c.certValidUntil ? c.certValidUntil.toISOString() : null,
        status: c.status,
        lastCheckedAt: c.lastCheckedAt ? c.lastCheckedAt.toISOString() : null,
        lastError: c.lastError,
        hasPassword: !!c.passwordEnc,
      }))
    : [];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">
          Integração PJe
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
          Conecte o escritório à API Pública DataJud do CNJ para acompanhar
          movimentações automaticamente, e cadastre credenciais MNI por tribunal
          para peticionar, juntar documentos e receber intimações eletrônicas
          com autenticação ICP-Brasil.
        </p>
      </header>

      {/* DataJud */}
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

      {/* MNI */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              MNI — Modelo Nacional de Interoperabilidade
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              Cadastre uma credencial por tribunal para habilitar consulta
              processual completa, peticionamento eletrônico, juntada de
              documentos e recebimento de intimações via SOAP autenticado
              (Resolução CNJ 185/2013).
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Homologação
          </span>
        </div>

        <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-zinc-800/60 dark:text-zinc-300">
          <p>
            <strong>Como funciona?</strong> Cada tribunal expõe um endpoint
            WSDL próprio. Após cadastrar a credencial e o endpoint, sua
            equipe pode disparar operações MNI (consulta completa, petição,
            juntada, intimações) diretamente da tela de um processo. As
            operações são enfileiradas e executadas pelo agente MNI do
            servidor em até alguns minutos, conforme limites do tribunal.
          </p>
          <p className="mt-2">
            <strong>Segurança:</strong> as senhas são cifradas com AES-256-GCM
            antes do armazenamento. Para certificados A1, registramos apenas
            metadados (nome, fingerprint, validade) — o binário .pfx é
            transferido de forma isolada para o agente de homologação.
          </p>
        </div>

        <div className="mt-5">
          {selectedCompanyId ? (
            <MniCredentialsManager
              companyId={selectedCompanyId}
              canSelectCompany={isAdmin}
              credentials={credentials}
            />
          ) : (
            <p className="text-sm text-slate-500">
              Selecione um escritório acima para gerenciar credenciais MNI.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import {
  saveJuditKey,
  setDefaultDataProvider,
  getProviderSnapshot,
} from "@/app/actions/data-providers";
import { saveDatajudKey } from "@/app/actions/pje";
import { ProvedoresManager } from "@/components/data-providers/providers-manager";
import {
  MniCredentialsManager,
  type MniCredentialItem,
} from "@/components/pje/mni-credentials-manager";

type Props = { searchParams: Promise<{ companyId?: string }> };

export default async function ProvedoresPage({ searchParams }: Props) {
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

  const [snapshot, credentials] = await Promise.all([
    selectedCompanyId ? getProviderSnapshot(selectedCompanyId) : null,
    selectedCompanyId
      ? prisma.mniCredential
          .findMany({
            where: { companyId: selectedCompanyId },
            orderBy: [{ tribunalLabel: "asc" }],
          })
          .then((rows) =>
            rows.map<MniCredentialItem>((c) => ({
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
          )
      : Promise.resolve([] as MniCredentialItem[]),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">
          Provedores de Dados
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
          Configure as fontes de dados processuais e as credenciais de
          interoperabilidade por tribunal. Todos os segredos são cifrados com
          AES-256-GCM antes do armazenamento.
        </p>
      </header>

      {/* ── APIs de consulta processual ── */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            APIs de consulta processual
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-zinc-400">
            Escolha qual provedor será usado por padrão nas buscas e defina
            as credenciais de cada um.
          </p>
        </div>

        <ProvedoresManager
          companies={companies}
          selectedCompanyId={selectedCompanyId}
          canSelectCompany={isAdmin}
          defaultDataProvider={snapshot?.defaultDataProvider ?? "DATAJUD"}
          maskedDatajudKey={snapshot?.maskedDatajudKey ?? null}
          maskedJuditKey={snapshot?.maskedJuditKey ?? null}
          fallbackDatajudEnv={snapshot?.fallbackDatajudEnv ?? false}
          saveDatajudAction={saveDatajudKey}
          saveJuditAction={saveJuditKey}
          setDefaultAction={setDefaultDataProvider}
        />
      </section>

      {/* ── MNI ── */}
      <section className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              MNI — Modelo Nacional de Interoperabilidade
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-zinc-400">
              Credenciais por tribunal para peticionamento eletrônico, juntada
              de documentos e recebimento de intimações via SOAP autenticado
              (Resolução CNJ 185/2013).
            </p>
          </div>
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-400">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Homologação
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-zinc-800/60 dark:text-zinc-300 space-y-1.5">
            <p>
              <strong>Como funciona?</strong> Cada tribunal expõe um endpoint
              WSDL próprio. Após cadastrar a credencial e o endpoint, sua equipe
              pode disparar operações MNI (consulta completa, petição, juntada,
              intimações) diretamente da tela de um processo.
            </p>
            <p>
              <strong>Segurança:</strong> as senhas são cifradas com AES-256-GCM.
              Para certificados A1, registramos apenas metadados (nome,
              fingerprint, validade).
            </p>
          </div>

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

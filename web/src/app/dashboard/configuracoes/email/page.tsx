import { requireAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { saveEmailConfig } from "@/app/actions/email-config";
import { EmailConfigForm } from "@/components/dashboard/email-config-form";

type Props = {
  searchParams: Promise<{ companyId?: string }>;
};

export default async function EmailConfigPage({ searchParams }: Props) {
  await requireAdmin();

  const { companyId } = await searchParams;

  const companies = await prisma.company.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const selectedCompanyId = companyId && companies.some((c) => c.id === companyId)
    ? companyId
    : companies[0]?.id ?? null;

  const config = selectedCompanyId
    ? await prisma.emailConfig.findUnique({ where: { companyId: selectedCompanyId } })
    : null;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-col gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">E-mail (SMTP / Gmail OAuth2)</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">Configure o envio de e-mails por empresa.</p>
        </div>
      </div>

      <div className="mt-8">
        {companies.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Nenhuma empresa cadastrada.</p>
        ) : (
          <EmailConfigForm
            key={selectedCompanyId}
            companies={companies}
            selectedCompanyId={selectedCompanyId}
            initial={config}
            saveAction={saveEmailConfig}
          />
        )}
      </div>
    </div>
  );
}

import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { saveEmailConfig } from "@/app/actions/email-config";
import { EmailConfigForm } from "@/components/dashboard/email-config-form";
import { ROLES } from "@/lib/roles";

type Props = {
  searchParams: Promise<{ companyId?: string }>;
};

export default async function EmailConfigPage({ searchParams }: Props) {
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
            canSelectCompany={isAdmin}
          />
        )}
      </div>
    </div>
  );
}

import { requireManagerOrAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { AparenciaForm } from "@/components/dashboard/aparencia-form";

export default async function AparenciaPage() {
  const session = await requireManagerOrAdmin();
  const { role, companyId } = session.user;

  let companies: { id: string; name: string; primaryColor: string | null; logoUrl: string | null }[] = [];
  let selectedCompanyId: string | null = null;

  if (role === ROLES.ADMIN) {
    companies = await prisma.company.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, primaryColor: true, logoUrl: true },
    });
    selectedCompanyId = companies[0]?.id ?? null;
  } else {
    if (companyId) {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true, name: true, primaryColor: true, logoUrl: true },
      });
      if (company) {
        companies = [company];
        selectedCompanyId = company.id;
      }
    }
  }

  const selectedCompany = companies.find((c) => c.id === selectedCompanyId) ?? null;
  const currentColor = selectedCompany?.primaryColor ?? null;
  const currentLogoUrl = selectedCompany?.logoUrl ?? null;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-8 flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Aparência</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Personalize as cores e a logo do sistema para refletir a identidade visual do escritório.
        </p>
      </div>

      {companies.length === 0 ? (
        <p className="text-sm text-slate-500">Nenhuma empresa disponível.</p>
      ) : (
        <AparenciaForm
          companies={companies}
          selectedCompanyId={selectedCompanyId}
          currentColor={currentColor}
          currentLogoUrl={currentLogoUrl}
          isAdmin={role === ROLES.ADMIN}
        />
      )}
    </div>
  );
}

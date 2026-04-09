import { requireAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { CompaniesCrud } from "@/components/crud/companies-crud";

export default async function EmpresasPage() {
  await requireAdmin();
  const companies = await prisma.company.findMany({ orderBy: { name: "asc" } });

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-col gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Escritórios (Empresas)</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">Gerencie os escritórios.</p>
        </div>
      </div>

      <CompaniesCrud companies={companies} />
    </div>
  );
}

import { requireAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { CompaniesCrud } from "@/components/crud/companies-crud";

export default async function EmpresasPage() {
  await requireAdmin();
  const companies = await prisma.company.findMany({ orderBy: { name: "asc" } });

  return (
    <div className="mx-auto max-w-5xl">
      <CompaniesCrud companies={companies} />
    </div>
  );
}

import { requireManagerAdminOrUser } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ClientsCrud } from "@/components/crud/clients-crud";
import { ROLES } from "@/lib/roles";

export default async function ClientesPage() {
  const session = await requireManagerAdminOrUser();
  const { role, companyId: userCompanyId } = session.user;
  const isAdmin = role === ROLES.ADMIN;
  const scopedCompanyId = isAdmin ? null : (userCompanyId ?? "__none__");

  const [clients, companies] = await Promise.all([
    prisma.user.findMany({
      where: {
        role: ROLES.CLIENT,
        ...(isAdmin ? {} : { companyId: scopedCompanyId ?? "__none__" }),
      },
      orderBy: { createdAt: "desc" },
      include: { company: true },
    }),
    prisma.company.findMany({
      where: isAdmin ? {} : { id: scopedCompanyId ?? "__none__" },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="mx-auto max-w-5xl">
      <ClientsCrud
        clients={clients.map((c) => ({
          id: c.id,
          name: c.name,
          username: c.username,
          email: c.email ?? null,
          phone: c.phone ?? null,
          address: c.address ?? null,
          cpfCnpj: c.cpfCnpj ?? null,
          companyId: c.companyId,
          companyName: c.company?.name ?? null,
          processDataProvider: c.processDataProvider === "JUDIT" ? "JUDIT" : "DATAJUD",
          juditTrackingDefault: c.juditTrackingDefault,
        }))}
        companies={companies.map((company) => ({
          id: company.id,
          name: company.name,
          defaultDataProvider: company.defaultDataProvider === "JUDIT" ? "JUDIT" : "DATAJUD",
        }))}
        canSelectCompany={isAdmin}
      />
    </div>
  );
}

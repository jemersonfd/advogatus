import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { PjeCredentialsManager, type PjeCredentialItem } from "@/components/pje/pje-credentials-manager";

type Props = { searchParams: Promise<{ companyId?: string }> };

export default async function CredenciaisPage({ searchParams }: Props) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as { id: string; role: string; companyId?: string | null };
  if (![ROLES.ADMIN, ROLES.MANAGER, ROLES.USER].includes(user.role as "ADMIN" | "MANAGER" | "USER")) {
    redirect("/dashboard");
  }
  const { companyId: queryId } = await searchParams;
  const isAdmin = user.role === ROLES.ADMIN;
  let companies: { id: string; name: string }[] = [];
  if (isAdmin) companies = await prisma.company.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  else if (user.companyId) {
    const company = await prisma.company.findUnique({ where: { id: user.companyId }, select: { id: true, name: true } });
    if (company) companies = [company];
  }
  const selectedCompanyId = isAdmin
    ? (queryId && companies.some((c) => c.id === queryId) ? queryId : companies[0]?.id ?? null)
    : companies[0]?.id ?? null;
  if (!selectedCompanyId) redirect("/dashboard");
  const roles = user.role === ROLES.USER ? [ROLES.USER] : [ROLES.MANAGER, ROLES.USER];
  const users = await prisma.user.findMany({
    where: {
      companyId: selectedCompanyId,
      role: { in: roles },
      ...(user.role === ROLES.USER ? { id: user.id } : {}),
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, role: true, oab: true, pjeCredential: { select: { loginHint: true, status: true, lastError: true } } },
  });
  const items: PjeCredentialItem[] = users.map((u) => ({
    id: u.id, name: u.name, role: u.role, oab: u.oab, loginHint: u.pjeCredential?.loginHint ?? null,
    status: u.pjeCredential?.status ?? null, lastError: u.pjeCredential?.lastError ?? null,
  }));
  return <div className="mx-auto max-w-3xl space-y-6">
    <header><h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Credenciais PJe</h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">Gerencie os acessos PJe dos advogados. A senha é enviada diretamente ao Cofre Judit e nunca fica armazenada nesta aplicação.</p>
    </header>
    <PjeCredentialsManager companies={companies} selectedCompanyId={selectedCompanyId} canSelectCompany={isAdmin} credentials={items} />
  </div>;
}
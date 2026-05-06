import { requireSession } from "@/lib/auth-helpers";
import { ROLES } from "@/lib/roles";
import { prisma } from "@/lib/prisma";
import { ClientPortalShell } from "@/components/dashboard/client-portal-shell";
import { HomeWidgetGrid } from "@/components/dashboard/home-widget-grid";

export default async function DashboardPage() {
  const session = await requireSession();

  // Cliente vê o "hub" do portal: cabeçalho com seus dados + grade de cards
  // (Dados, Contatos, Documentos, Contratos, Financeiro, Processos, Conta).
  if (session.user.role === ROLES.CLIENT) {
    const userId = session.user.id;
    const companyId = session.user.companyId ?? "__none__";
    const [user, contacts, documents, contracts, agreements, processes] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        include: { company: { select: { name: true } } },
      }),
      prisma.contact.count({ where: { clientId: userId, companyId } }),
      prisma.document.count({ where: { clientId: userId, companyId } }),
      prisma.contract.count({ where: { clientId: userId, companyId } }),
      prisma.financialAgreement.count({ where: { clientId: userId, companyId } }),
      prisma.process.count({ where: { clientId: userId, companyId } }),
    ]);

    if (!user) {
      return (
        <div className="mx-auto max-w-5xl">
          <p className="text-sm text-slate-500 dark:text-zinc-400">Usuário não encontrado.</p>
        </div>
      );
    }

    return (
      <div className="mx-auto max-w-5xl">
        <ClientPortalShell
          client={{
            id: user.id,
            name: user.name,
            username: user.username,
            email: user.email,
            phone: user.phone,
            cpfCnpj: user.cpfCnpj,
            companyName: user.company?.name ?? null,
          }}
          counts={{ contacts, documents, contracts, agreements, processes }}
        />
      </div>
    );
  }

  // Admin / Manager / User: nova Página Inicial com widgets personalizáveis.
  return <HomeWidgetGrid userId={session.user.id} role={session.user.role} />;
}

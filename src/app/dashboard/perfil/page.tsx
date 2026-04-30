import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { ProfileTabs } from "@/components/account/profile-tabs";
import { ClientPortalSectionHeader } from "@/components/client-portal/section-header";

const roleLabels: Record<string, string> = {
  [ROLES.ADMIN]: "Admin da plataforma",
  [ROLES.MANAGER]: "Sócio / Gestor",
  [ROLES.USER]: "Advogado",
  [ROLES.CLIENT]: "Cliente",
};

export default async function ProfilePage() {
  const session = await requireSession();

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      username: true,
      email: true,
      phone: true,
      oab: true,
      role: true,
      avatarUrl: true,
      notificationsEnabled: true,
      notificationLeadMinutes: true,
    },
  });

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <p className="text-sm text-slate-500 dark:text-zinc-400">Usuário não encontrado.</p>
      </div>
    );
  }

  const isClient = user.role === ROLES.CLIENT;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      {isClient ? (
        <ClientPortalSectionHeader title="Conta" />
      ) : (
        <header>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Meu perfil</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
            Gerencie seus dados, senha e preferências de notificação.
          </p>
        </header>
      )}

      <ProfileTabs
        initial={{
          name: user.name,
          username: user.username,
          email: user.email,
          phone: user.phone,
          oab: user.oab,
          avatarUrl: user.avatarUrl,
          notificationsEnabled: user.notificationsEnabled,
          notificationLeadMinutes: user.notificationLeadMinutes,
        }}
        roleLabel={roleLabels[user.role] ?? user.role}
        showOab={!isClient}
        emailRequired={!isClient}
      />
    </div>
  );
}

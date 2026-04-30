import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { ProfileForm } from "@/components/account/profile-form";
import { ChangePasswordForm } from "@/components/account/change-password-form";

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
      <header>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Meu perfil</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
          Atualize seus dados pessoais, foto e senha de acesso.
        </p>
      </header>

      <ProfileForm
        initial={{
          name: user.name,
          username: user.username,
          email: user.email,
          phone: user.phone,
          oab: user.oab,
          avatarUrl: user.avatarUrl,
        }}
        roleLabel={roleLabels[user.role] ?? user.role}
        showOab={!isClient}
        emailRequired={!isClient}
      />

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="mb-1 text-lg font-semibold text-slate-900 dark:text-white">Trocar senha</h2>
        <p className="mb-5 text-xs text-slate-400 dark:text-zinc-500">
          Defina uma nova senha de acesso. Você precisará informar a senha atual para confirmar.
        </p>
        <ChangePasswordForm />
      </section>
    </div>
  );
}

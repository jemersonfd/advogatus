import { requireSession } from "@/lib/auth-helpers";
import { ChangePasswordForm } from "@/components/account/change-password-form";

export default async function ChangePasswordPage() {
  await requireSession();
  return (
    <div className="mx-auto w-full max-w-xl">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Alterar minha senha</h1>
        <p className="mt-1 text-sm text-slate-500">
          Defina uma nova senha de acesso. Você precisará informar a senha atual para confirmar.
        </p>
      </header>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <ChangePasswordForm />
      </section>
    </div>
  );
}

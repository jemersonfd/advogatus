import { requireAdmin } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { saveEmailConfig } from "@/app/actions/email-config";
import { EmailConfigForm } from "@/components/dashboard/email-config-form";

export default async function EmailConfigPage() {
  await requireAdmin();
  const config = await prisma.emailConfig.findUnique({ where: { id: "default" } });

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-col gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">E-mail (SMTP / Gmail OAuth2)</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">Configure o envio de e-mails.</p>
        </div>
      </div>

      <div className="mt-8">
        <EmailConfigForm initial={config} saveAction={saveEmailConfig} />
      </div>
    </div>
  );
}

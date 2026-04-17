import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { DocumentsCrud } from "@/components/crud/documents-crud";
import { ROLES } from "@/lib/roles";

export const metadata = { title: "Documentos" };

export default async function DocumentosPage() {
  const session = await requireSession();
  const user = session.user as { id: string; role: string; companyId?: string | null };

  const { companyId, role } = user;
  if (!companyId) {
    return (
      <div className="rounded-xl bg-amber-50 p-6 text-amber-700 dark:bg-amber-900/20 dark:text-amber-400">
        Sem empresa vinculada.
      </div>
    );
  }

  const docs = await prisma.document.findMany({
    where: { companyId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      mimeType: true,
      size: true,
      createdAt: true,
      uploadedBy: { select: { name: true } },
    },
  });

  const canDelete = true;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="rounded-2xl bg-white p-6 shadow-sm dark:bg-zinc-900">
        <DocumentsCrud initialDocs={docs} canDelete={canDelete} />
      </div>
    </div>
  );
}

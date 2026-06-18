import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/roles";
import { DocumentsView } from "@/components/client-portal/documents-view";
import { ClientPortalSectionHeader } from "@/components/client-portal/section-header";

export default async function MyDocumentosPage() {
  const session = await requireSession();
  if (session.user.role !== ROLES.CLIENT) redirect("/dashboard");

  const docs = await prisma.document.findMany({
    where: {
      clientId: session.user.id,
      companyId: session.user.companyId ?? "__none__",
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      mimeType: true,
      size: true,
      createdAt: true,
      uploadedById: true,
      uploadedBy: { select: { name: true } },
    },
  });

  return (
    <div className="mx-auto max-w-5xl">
      <ClientPortalSectionHeader title="Documentos" />
      <DocumentsView
        docs={docs.map((d) => ({ ...d, createdAt: new Date(d.createdAt) }))}
        clientUserId={session.user.id}
      />
    </div>
  );
}

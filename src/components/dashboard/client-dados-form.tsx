"use client";

import { useRouter } from "next/navigation";
import { ClientEditForm, type ClientItem } from "@/components/crud/clients-crud";

type Company = { id: string; name: string };

export function ClientDadosForm({
  client,
  companies,
  canSelectCompany,
  clientId,
}: {
  client: ClientItem;
  companies: Company[];
  canSelectCompany: boolean;
  clientId: string;
}) {
  const router = useRouter();

  return (
    <ClientEditForm
      client={client}
      companies={companies}
      canSelectCompany={canSelectCompany}
      onSubmitted={() => router.push(`/dashboard/clientes/${clientId}`)}
    />
  );
}

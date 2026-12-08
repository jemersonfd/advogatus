"use client";

import { useRouter } from "next/navigation";
import { ClientEditForm, type ClientCompanyOption, type ClientItem } from "@/components/crud/clients-crud";

export function ClientDadosForm({
  client,
  companies,
  canSelectCompany,
  clientId,
}: {
  client: ClientItem;
  companies: ClientCompanyOption[];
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

import { redirect } from "next/navigation";

type Props = { searchParams: Promise<{ companyId?: string }> };

export default async function PjeConfigRedirect({ searchParams }: Props) {
  const { companyId } = await searchParams;
  const qs = companyId ? `?companyId=${companyId}` : "";
  redirect(`/dashboard/configuracoes/provedores${qs}`);
}

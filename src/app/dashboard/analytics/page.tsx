import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth-helpers";
import { ROLES } from "@/lib/roles";
import { getAnalyticsData } from "@/lib/analytics-data";
import { AnalyticsGrid } from "@/components/dashboard/analytics-grid";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const session = await requireSession();

  if (session.user.role === ROLES.CLIENT) {
    redirect("/dashboard");
  }

  const data = await getAnalyticsData(session);

  return <AnalyticsGrid data={data} />;
}

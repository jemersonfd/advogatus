import { requireSession } from "@/lib/auth-helpers";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();

  return (
    <DashboardShell
      user={{
        name: session.user.name,
        email: session.user.email,
        role: session.user.role,
        companyName: session.user.companyName,
      }}
    >
      {children}
    </DashboardShell>
  );
}

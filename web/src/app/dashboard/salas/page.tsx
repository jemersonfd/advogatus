import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { RoomsCrud } from "@/components/crud/rooms-crud";
import { ROLES } from "@/lib/roles";

export const metadata = { title: "Salas" };

export default async function SalasPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const user = session.user as { id: string; role: string; companyId?: string | null };

  if (user.role === ROLES.CLIENT) redirect("/dashboard");

  let rooms: { id: string; name: string }[] = [];

  if (user.role === ROLES.ADMIN) {
    rooms = await prisma.room.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
  } else {
    if (!user.companyId) redirect("/dashboard");
    rooms = await prisma.room.findMany({
      where: { companyId: user.companyId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Salas</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
          Gerencie as salas de reunião e audiência do escritório.
        </p>
      </div>

      <RoomsCrud initialRooms={rooms} />
    </div>
  );
}

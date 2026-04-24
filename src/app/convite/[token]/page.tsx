import { getEventInviteByToken, respondEventInviteByToken } from "@/app/actions/event-invite";
import { notFound, redirect } from "next/navigation";

interface PageProps {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ action?: string }>;
}

function formatDate(d: Date) {
  return d.toLocaleString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function ConvitePage({ params, searchParams }: PageProps) {
  const { token } = await params;
  const { action } = await searchParams;

  if (!token) return notFound();

  if (action === "accept" || action === "reject") {
    const status = action === "accept" ? "ACCEPTED" : "REJECTED";
    const invite = await getEventInviteByToken(token);
    if (!invite) return notFound();

    if (invite.status === "PENDING") {
      await respondEventInviteByToken(token, status);
    }

    const finalStatus = invite.status === "PENDING" ? status : invite.status;
    const isAccepted = finalStatus === "ACCEPTED";
    const emoji = isAccepted ? "✅" : "❌";
    const label = isAccepted ? "Presença confirmada!" : "Ausência informada.";
    const sub = isAccepted
      ? "Você confirmou presença. O organizador foi notificado."
      : "Você informou que não poderá comparecer. O organizador foi notificado.";

    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-lg ring-1 ring-slate-200">
          <div
            className={`mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full text-3xl ${
              isAccepted ? "bg-green-50" : "bg-red-50"
            }`}
          >
            {emoji}
          </div>
          <h1 className={`mb-2 text-2xl font-bold ${isAccepted ? "text-green-700" : "text-red-700"}`}>
            {label}
          </h1>
          <p className="mb-6 text-slate-500">{sub}</p>
          <div className="rounded-xl bg-slate-50 p-4 text-left">
            <p className="text-sm font-semibold text-slate-800">{invite.event.title}</p>
            <p className="mt-1 text-xs text-slate-500">{formatDate(invite.event.startAt)}</p>
          </div>
        </div>
      </main>
    );
  }

  const invite = await getEventInviteByToken(token);
  if (!invite) return notFound();

  async function handleAccept() {
    "use server";
    redirect(`/convite/${token}?action=accept`);
  }

  async function handleReject() {
    "use server";
    redirect(`/convite/${token}?action=reject`);
  }

  const alreadyResponded = invite.status !== "PENDING";

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-lg ring-1 ring-slate-200">
        <div className="bg-[#1a4f7e] px-8 py-6 text-white">
          <p className="text-sm font-medium opacity-80">Convite para compromisso</p>
          <h1 className="mt-1 text-2xl font-bold">{invite.event.title}</h1>
        </div>

        <div className="p-8">
          <div className="space-y-2 rounded-xl bg-slate-50 p-4">
            <div className="flex items-start gap-3">
              <svg
                className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
                />
              </svg>
              <div>
                <p className="text-sm font-medium text-slate-800">{formatDate(invite.event.startAt)}</p>
                <p className="text-xs text-slate-500">
                  até{" "}
                  {invite.event.endAt.toLocaleString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            </div>
            {invite.event.organizerName && (
              <div className="flex items-center gap-3">
                <svg
                  className="h-4 w-4 shrink-0 text-slate-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0"
                  />
                </svg>
                <p className="text-sm text-slate-600">
                  Organizado por <span className="font-medium">{invite.event.organizerName}</span>
                </p>
              </div>
            )}
            {invite.event.description && (
              <div className="flex items-start gap-3">
                <svg
                  className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25H12"
                  />
                </svg>
                <p className="text-sm text-slate-600">{invite.event.description}</p>
              </div>
            )}
          </div>

          {alreadyResponded ? (
            <div className="mt-6 rounded-xl border border-slate-200 p-4 text-center">
              <p className="text-sm text-slate-500">
                {invite.status === "ACCEPTED"
                  ? "✅ Você já confirmou presença neste compromisso."
                  : "❌ Você já informou que não poderá comparecer."}
              </p>
            </div>
          ) : (
            <div className="mt-6 flex flex-col gap-3">
              <form action={handleAccept}>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-green-600 py-3.5 text-base font-semibold text-white shadow-sm transition-colors hover:bg-green-700 active:scale-[0.98]"
                >
                  ✅ Confirmar presença
                </button>
              </form>
              <form action={handleReject}>
                <button
                  type="submit"
                  className="w-full rounded-xl border border-slate-300 bg-white py-3.5 text-base font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 active:scale-[0.98]"
                >
                  ❌ Não poderei comparecer
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

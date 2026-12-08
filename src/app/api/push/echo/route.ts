import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as Record<string, unknown>;
    console.log("[SW-Echo] Evento recebido do service worker:", JSON.stringify(body));
  } catch {
    console.log("[SW-Echo] Recebido (sem body)");
  }
  return NextResponse.json({ ok: true });
}

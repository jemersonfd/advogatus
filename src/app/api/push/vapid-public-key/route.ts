import { NextResponse } from "next/server";

export function GET() {
  const key = process.env.VAPID_PUBLIC_KEY;
  if (!key) {
    return NextResponse.json({ error: "VAPID não configurado" }, { status: 500 });
  }
  return NextResponse.json({ publicKey: key });
}

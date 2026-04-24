import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { extractBrandHex } from "@/lib/theme";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const slug = searchParams.get("slug");
  const rawSize = parseInt(searchParams.get("size") ?? "512", 10);
  const size = Math.min(Math.max(Number.isFinite(rawSize) ? rawSize : 512, 64), 512);

  if (!slug) {
    return new Response("Parâmetro slug obrigatório", { status: 400 });
  }

  const company = await prisma.company.findUnique({
    where: { slug },
    select: { name: true, primaryColor: true, logoUrl: true },
  });

  if (!company) {
    return new Response("Empresa não encontrada", { status: 404 });
  }

  const brandHex = extractBrandHex(company.primaryColor ?? "#1a4f7e");

  const initials = company.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w: string) => w[0])
    .join("")
    .toUpperCase();

  const fontSize = Math.round(size * 0.4);

  return new ImageResponse(
    (
      <div
        style={{
          width: size,
          height: size,
          backgroundColor: brandHex,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {company.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={company.logoUrl}
            alt={company.name}
            width={size}
            height={size}
            style={{ objectFit: "cover", width: size, height: size }}
          />
        ) : (
          <span
            style={{
              color: "#ffffff",
              fontSize,
              fontWeight: "bold",
              letterSpacing: "-0.02em",
              fontFamily: "sans-serif",
            }}
          >
            {initials}
          </span>
        )}
      </div>
    ),
    { width: size, height: size }
  );
}

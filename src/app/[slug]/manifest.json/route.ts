import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { extractBrandHex } from "@/lib/theme";

export const dynamic = "force-dynamic";

interface Params {
  slug: string;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<Params> }
) {
  const { slug } = await params;

  const company = await prisma.company.findUnique({
    where: { slug },
    select: { name: true, primaryColor: true },
  });

  if (!company) {
    return NextResponse.json({ error: "Empresa não encontrada" }, { status: 404 });
  }

  const brandHex = extractBrandHex(company.primaryColor ?? "#1a4f7e");
  const iconBase = `/api/pwa/icon?slug=${encodeURIComponent(slug)}`;
  const shortName = company.name.split(" ").slice(0, 2).join(" ");

  const manifest = {
    name: company.name,
    short_name: shortName,
    description: `${company.name} — Gestão jurídica`,
    start_url: `/${slug}`,
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: brandHex,
    orientation: "portrait-primary",
    lang: "pt-BR",
    categories: ["business", "productivity"],
    icons: [
      {
        src: `${iconBase}&size=192`,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${iconBase}&size=512`,
        sizes: "512x512",
        type: "image/png",
        purpose: "any maskable",
      },
    ],
    shortcuts: [
      {
        name: "Agenda",
        short_name: "Agenda",
        description: "Abrir a agenda",
        url: "/dashboard/agenda",
        icons: [{ src: `${iconBase}&size=192`, sizes: "192x192" }],
      },
      {
        name: "Clientes",
        short_name: "Clientes",
        description: "Ver lista de clientes",
        url: "/dashboard/clientes",
        icons: [{ src: `${iconBase}&size=192`, sizes: "192x192" }],
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}

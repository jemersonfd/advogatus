import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const slug = "escritorio-pereira";
  const company = await prisma.company.upsert({
    where: { slug },
    update: {},
    create: {
      name: "Escritório Pereira",
      cnpj: "00.000.000/0001-00",
      slug,
      state: "SP",
      city: "São Paulo",
      primaryColor: "#1a4f7e",
    },
  });
  console.log("Empresa:", { id: company.id, name: company.name, slug: company.slug });

  const passwordHash = await bcrypt.hash("123456", 10);
  const user = await prisma.user.upsert({
    where: { username: "avinicius" },
    update: {
      passwordHash,
      role: "CLIENT",
      companyId: company.id,
      name: "A. Vinicius",
    },
    create: {
      username: "avinicius",
      name: "A. Vinicius",
      passwordHash,
      role: "CLIENT",
      companyId: company.id,
    },
  });
  console.log("Usuário:", { id: user.id, username: user.username, role: user.role, companyId: user.companyId });
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());

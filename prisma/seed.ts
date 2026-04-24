import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("senha123", 10);

  const admin = await prisma.user.upsert({
    where: { email: "admin@advogados.local" },
    update: { username: "admin" },
    create: {
      email: "admin@advogados.local",
      username: "admin",
      passwordHash,
      name: "Administrador",
      role: "ADMIN",
      acceptedTermsAt: new Date(),
    },
  });

  const company = await prisma.company.upsert({
    where: { id: "seed-company-1" },
    update: {},
    create: {
      id: "seed-company-1",
      name: "Escritório Silva & Associados",
      cnpj: "12345678000190",
      state: "SP",
      city: "São Paulo",
    },
  });

  await prisma.emailConfig.upsert({
    where: { companyId: company.id },
    create: {
      companyId: company.id,
      provider: "SMTP",
      smtpHost: "smtp.exemplo.com",
      smtpPort: 587,
      smtpSecure: true,
      fromEmail: "noreply@exemplo.com",
    },
    update: {},
  });

  await prisma.user.upsert({
    where: { email: "socio@escritorio.local" },
    update: { username: "socio" },
    create: {
      email: "socio@escritorio.local",
      username: "socio",
      passwordHash,
      name: "Dr. João Silva",
      role: "MANAGER",
      companyId: company.id,
      acceptedTermsAt: new Date(),
    },
  });

  await prisma.user.upsert({
    where: { email: "advogado@escritorio.local" },
    update: { username: "advogado", agendaColor: "mint" },
    create: {
      email: "advogado@escritorio.local",
      username: "advogado",
      passwordHash,
      name: "Dra. Maria Santos",
      role: "USER",
      companyId: company.id,
      agendaColor: "mint",
      acceptedTermsAt: new Date(),
    },
  });

  // Cliente de demonstracao (role=CLIENT, sem e-mail obrigatorio)
  const clientExists = await prisma.user.findUnique({ where: { username: "cliente.alpha" } });
  if (!clientExists) {
    await prisma.user.create({
      data: {
        username: "cliente.alpha",
        email: null,
        passwordHash,
        name: "Cliente Alpha",
        role: "CLIENT",
        companyId: company.id,
        acceptedTermsAt: new Date(),
      },
    });
  }

  const processCount = await prisma.process.count({ where: { companyId: company.id } });
  if (processCount === 0) {
    await prisma.process.createMany({
      data: [
        {
          title: "Ação trabalhista — Empresa X",
          number: "0001234-12.2024.5.02.0001",
          status: "ACTIVE",
          companyId: company.id,
        },
        {
          title: "Recurso cível — Cliente Y",
          number: "1002345-45.2023.8.26.0100",
          status: "ACTIVE",
          companyId: company.id,
        },
      ],
    });
  }

  const deadlineCount = await prisma.deadline.count({ where: { companyId: company.id } });
  if (deadlineCount === 0) {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    const d2 = new Date();
    d2.setDate(d2.getDate() + 12);
    await prisma.deadline.createMany({
      data: [
        { title: "Contestação", dueDate: d, companyId: company.id },
        { title: "Audiência inicial", dueDate: d2, companyId: company.id },
      ],
    });
  }

  const manager = await prisma.user.findUnique({ where: { email: "socio@escritorio.local" } });
  const lawyer = await prisma.user.findUnique({ where: { email: "advogado@escritorio.local" } });
  if (manager && lawyer) {
    const eventCount = await prisma.calendarEvent.count({ where: { companyId: company.id } });
    if (eventCount === 0) {
      const start1 = new Date();
      start1.setHours(10, 0, 0, 0);
      const end1 = new Date(start1);
      end1.setHours(11, 0, 0, 0);
      const start2 = new Date();
      start2.setDate(start2.getDate() + 1);
      start2.setHours(14, 30, 0, 0);
      const end2 = new Date(start2);
      end2.setHours(15, 30, 0, 0);

      await prisma.calendarEvent.createMany({
        data: [
          {
            title: "Reunião interna de estratégia",
            description: "Alinhamento de processos prioritários da semana.",
            startAt: start1,
            endAt: end1,
            companyId: company.id,
            createdById: manager.id,
          },
          {
            title: "Atendimento cliente Alpha",
            description: "Revisão documental e próximos passos.",
            startAt: start2,
            endAt: end2,
            companyId: company.id,
            createdById: lawyer.id,
          },
        ],
      });
    }
  }

  console.log("Seed OK. Contas de teste (senha: senha123):");
  console.log("  Admin:", admin.email);
  console.log("  Sócio (Manager): socio@escritorio.local");
  console.log("  Advogado (User): advogado@escritorio.local");
  console.log("  Cliente (Client): cliente.alpha (login por username, sem e-mail)");
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    prisma.$disconnect();
    process.exit(1);
  });

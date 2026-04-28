// @ts-nocheck
// =====================================================================
// ATENÇÃO — SCRIPT ARQUIVADO. NÃO EXECUTE.
// =====================================================================
// Este script foi a primeira passada de migração dos dados do Contract
// para o FinancialAgreement. Hoje a fonte canônica para qualquer ambiente
// novo é a SQL migration:
//
//   prisma/migrations/20260428000000_financial_agreements/migration.sql
//
// que faz a mesma cópia (Contract → Agreement + Installments + link M2M)
// dentro de um bloco PL/pgSQL e depois dropa os campos antigos. Esse script
// TS referencia campos do Contract que JÁ NÃO EXISTEM mais no schema
// (totalValue, downPayment, installmentsCount, installments), por isso o
// `// @ts-nocheck` acima e por isso ele não deve mais ser executado.
// Mantido apenas como registro histórico.
// =====================================================================
/**
 * Migração única: Contract.{totalValue,downPayment,installmentsCount,installments}
 * → FinancialAgreement + AgreementInstallment + ContractAgreement (M2M).
 *
 * Para cada Contract existente:
 *  1. Cria 1 FinancialAgreement com os mesmos campos financeiros.
 *  2. Copia todas as ContractInstallment para AgreementInstallment.
 *  3. Cria a junção ContractAgreement(contractId, agreementId).
 *
 * Idempotente: se já existir um FinancialAgreement com mesmo (clientId, name,
 * startDate), o contrato é pulado.
 *
 * Rodar uma única vez:
 *   npx tsx scripts/migrate-contracts-to-agreements.ts
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const contracts = await prisma.contract.findMany({
    include: { installments: { orderBy: { sequence: "asc" } } },
    orderBy: { createdAt: "asc" },
  });

  console.log(`[migrate] ${contracts.length} contrato(s) encontrado(s).`);

  let migrated = 0;
  let skipped = 0;

  for (const c of contracts) {
    const existing = await prisma.financialAgreement.findFirst({
      where: { clientId: c.clientId, name: c.name, startDate: c.startDate },
      select: { id: true },
    });
    if (existing) {
      console.log(
        `[migrate] pulando contrato ${c.id} (${c.name}) — já existe agreement ${existing.id}`,
      );
      skipped++;
      continue;
    }

    await prisma.$transaction(async (tx) => {
      const agreement = await tx.financialAgreement.create({
        data: {
          name: c.name,
          startDate: c.startDate,
          totalValue: c.totalValue,
          downPayment: c.downPayment,
          installmentsCount: c.installmentsCount,
          clientId: c.clientId,
          companyId: c.companyId,
          documentId: c.documentId,
          installments: {
            create: c.installments.map((inst) => ({
              sequence: inst.sequence,
              dueDate: inst.dueDate,
              amount: inst.amount,
            })),
          },
        },
      });
      await tx.contractAgreement.create({
        data: { contractId: c.id, agreementId: agreement.id },
      });
      console.log(
        `[migrate] contrato ${c.id} (${c.name}) → agreement ${agreement.id} (${c.installments.length} parcela(s))`,
      );
    });
    migrated++;
  }

  const totals = await Promise.all([
    prisma.financialAgreement.count(),
    prisma.agreementInstallment.count(),
    prisma.contractAgreement.count(),
  ]);
  console.log(
    `[migrate] OK. Migrados=${migrated}, Pulados=${skipped}. ` +
      `Totais: agreements=${totals[0]}, installments=${totals[1]}, links=${totals[2]}.`,
  );
}

main()
  .catch((err) => {
    console.error("[migrate] FALHOU:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

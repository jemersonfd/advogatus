#!/bin/bash
set -e

echo "==> Instalando dependências..."
npm install --legacy-peer-deps

echo "==> Gerando Prisma Client..."
npx prisma generate

echo "==> Aplicando migrações pendentes..."
npx prisma migrate deploy

echo "==> Post-merge concluído."

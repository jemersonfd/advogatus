#!/bin/bash
set -e
npm ci
npx prisma migrate deploy
npm run build

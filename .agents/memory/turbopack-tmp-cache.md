---
name: Turbopack cache em /tmp
description: Por que e como o cache Turbopack foi movido para /tmp para dev no Replit.
---

## Regra

No modo dev, o cache do Turbopack (distDir) deve ficar em `/tmp/next`, não em `.next`.

**Why:** O workspace do Replit usa um filesystem de rede (`/dev/vde`). O próprio Turbopack detecta e avisa: "Slow filesystem detected. The benchmark took 342-359ms." O cache `.next/dev` cresceu para 1.5GB na rede, causando latências altíssimas em toda compilação.

**How to apply:**
- `package.json` → `"dev": "NEXT_DIST_DIR=/tmp/next next dev -p 5000 -H 0.0.0.0"`
- `next.config.ts` → `distDir: process.env.NEXT_DIST_DIR ?? ".next"`
- O build/start de produção continuam usando `.next` normalmente (sem a env var)
- `/tmp` é volátil (perdido no restart), mas o cache de dev já é regenerado em cada restart

## O que NÃO fazer

- Não rodar `tsc --noEmit` — sempre dá timeout (>120s) neste projeto. Usar erros do HMR/Turbopack em vez disso.
- Não deixar o cache crescer em `.next/dev` — se necessário, rodar `rm -rf .next/dev`.

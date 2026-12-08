---
name: Tailwind v4 source scanning — corrigir varredura de node_modules aninhados
description: O oxide scanner do Tailwind v4 varre node_modules aninhados (fora do root) se não configurado explicitamente. @source not com caminhos ../.. não funciona.
---

## Problema
Tailwind v4 oxide scanner auto-detecta arquivos de TODA a árvore do projeto a partir de process.cwd(). Ele exclui o node_modules raiz automaticamente, mas NÃO exclui node_modules aninhados (ex: artifacts/mockup-sandbox/node_modules/).

Arquivos JS minificados nesses node_modules contêm strings como `cmdk-group-heading` em contexto binário, gerando classes CSS inválidas tipo `[&_[<STX>p-heading]]:px-2`.

## O que NÃO funcionou
- `@source not "../../artifacts/**"` — o oxide não suporta traversal `..` em padrões de glob
- `@source not "/tmp/**"` — caminhos absolutos não funcionam no oxide
- `@source not "../../artifacts"` (sem `/**`) — também falhou

## Solução correta
Configurar `base: "./src"` no postcss.config.mjs:
```js
const config = {
  plugins: {
    "@tailwindcss/postcss": { base: "./src" },
  },
};
```
Isso limita a varredura automática a `./src/**/*`, excluindo artifacts/, prisma/, .local/, etc.

**Why:** O plugin lê `e.base ?? process.cwd()` como raiz da detecção automática. Com `base: "./src"`, o scanner só varre `src/**.

## Como aplicar
Após qualquer mudança no postcss.config.mjs: limpar cache (`rm -rf /tmp/next .next`) e reiniciar.

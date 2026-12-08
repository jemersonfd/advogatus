---
name: Turbopack /tmp cache for dev performance
description: Mover o cache do Turbopack para disco local (/tmp) melhora drasticamente o tempo de compilação em dev no Replit.
---

## Regra
Verificar o caminho efetivo do `distDir` nos logs e no Git antes de assumir que `NEXT_DIST_DIR=/tmp/next` usa o `/tmp` do sistema. Neste workspace ele apareceu como `workspace/tmp/next`, no filesystem de rede.

## Por que funciona
O filesystem de rede do Replit é lento e um diretório temporário realmente local pode acelerar compilações. Porém, o valor absoluto configurado pode ser resolvido dentro do workspace pelo `distDir`, gerando muitos arquivos no Git sem o ganho esperado.

## Como aplicar
- Confira o caminho indicado pelo aviso do Next/Turbopack e `git status` antes de limpar ou aceitar a alteração do script.
- Use uma localização temporária que o Next resolva fora do workspace; confirme que ela não aparece como arquivos gerados no repositório.

## Gotcha
- Next.js adiciona entradas do diretório de build ao `tsconfig.json` automaticamente — isso é esperado e necessário para tipos.
- Ao reiniciar após problemas de CSS, remova apenas o diretório de build efetivo e `.next`; confirme os caminhos antes de apagar.

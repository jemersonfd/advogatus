---
name: Compatibilidade de testes
description: Particularidades do Prisma e da automação de navegador neste ambiente.
---

Delegates Prisma são proxies dinâmicos e podem falhar com `node:test mock.method` mesmo quando o método é acessível normalmente. Em testes isolados sem banco, injete o cliente completo antes de importar os módulos consumidores.

**Why:** O mock baseado em descritor encontrou método indefinido no proxy; a injeção prévia evitou qualquer acesso ao banco real.

**How to apply:** Use um processo de teste isolado e restaure o cliente global. Não transforme essa injeção em um caminho de execução da aplicação.

O tipo de subagente `testing` foi rejeitado como desconhecido neste ambiente em 2026-10-22, apesar de a documentação estar presente.

**Why:** A disponibilidade declarada não garantiu a execução do callback. Um navegador local via Playwright e Chromium do ambiente permitiu a conferência sem mudar a autenticação.

**How to apply:** Se ocorrer a mesma rejeição, use o fallback local; não repita tentativas idênticas nem crie bypass de login. Credenciais de teste devem permanecer transitórias e nunca entrar em arquivos.

Não trate HTML renderizado pelo servidor ou ausência de erros JavaScript como prova de hidratação interativa em testes locais do Next dev.

**Why:** O transporte de teste conseguiu mostrar botões sem habilitar a interação enquanto o canal HMR estava bloqueado. Trocar simplesmente para localhost também perdeu a origem dos cookies seguros; interceptar multipart omitiu bytes binários do arquivo e simulou falsamente um CSV vazio.

**How to apply:** Faça login normalmente e teste uma interação real. Se precisar de transporte local, preserve a origem HTTPS, o canal WebSocket e os bytes do arquivo selecionado. Distinga limitações do transporte de teste de falhas da aplicação antes de alterar o produto.

Falhas do TypeScript apenas em validadores gerados pelo Next podem vir de arquivos truncados/sobrepostos, não das rotas da aplicação. Gerar tipos de produção não reescreve necessariamente os tipos de desenvolvimento.

**Why:** Após reinício/compilação de desenvolvimento, um validator continha fragmentos de comentários como código; regenerar o diretório efetivamente afetado eliminou os erros sem alterar as rotas.

**How to apply:** Confira qual diretório aparece no diagnóstico e regenere os tipos desse diretório, sem editar validadores à mão nem relaxar checagens. Revise inclusões que o gerador acrescentar automaticamente ao tsconfig para não deixar caminhos de diagnóstico temporários.

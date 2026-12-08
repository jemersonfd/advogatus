---
name: Prisma migration history drift
description: Como proceder quando o banco de desenvolvimento já tem alterações cujo registro de migração está ausente ou falhou.
---

# Histórico de migrações Prisma desalinhado

Antes de marcar uma migração falha como aplicada, compare cada efeito do SQL da migração com o esquema real do banco de desenvolvimento. Só resolva como aplicada quando todas as alterações já estiverem presentes; caso contrário, pare e planeje uma correção não destrutiva.

**Why:** O banco de desenvolvimento pode conter colunas criadas anteriormente fora do histórico rastreado, fazendo `migrate deploy` falhar ao tentar criá-las de novo.

**How to apply:** Consulte `_prisma_migrations` e `information_schema` no ambiente de desenvolvimento, leia a migração inteira e confirme todos os efeitos antes de usar `prisma migrate resolve`. Nunca use esse procedimento para ignorar uma migração parcialmente aplicada ou no banco de produção.

## Falha ao reproduzir o histórico no shadow database

Neste projeto, `prisma migrate dev` pode parar antes da migração pendente porque uma migração antiga não constrói a tabela `Room` no shadow database.

**Why:** O bloqueio ocorre durante a validação do histórico, antes de aplicar a nova migração ao banco de desenvolvimento; não indica que a migração pendente já foi aplicada.

**How to apply:** Não aceite reset nem marque a migração como aplicada. Confirme que o alvo é desenvolvimento e que `prisma migrate status` lista apenas a migração desejada como pendente; então `prisma migrate deploy` pode aplicá-la sem reproduzir o shadow. Nunca use esse caminho no banco de produção.

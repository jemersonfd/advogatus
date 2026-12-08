---
name: Reutilização de consulta quente Judit
description: Regra de concorrência e cobrança para consultas processuais via requests.
---

Uma consulta quente Judit deve ser vinculada ao CNJ e reutilizada por até 24 horas. A criação precisa ser serializada no banco para impedir que UI, cron ou chamadas concorrentes enviem múltiplos `POST /requests`.

**Why:** A documentação informa que cada requisição enviada pode ser cobrada, mesmo quando a Judit reaproveita sua captura diária. Não foi encontrada uma chave pública de idempotência para esse endpoint.

**How to apply:** Só o solicitante originalmente autorizado pode retomar uma consulta persistida; reconfirme sua credencial e escritório. Nunca reutilize se o CNJ mudou. Outro solicitante com credencial própria pode consultar o cache, mas não retomar a consulta anterior nem abrir captura duplicada enquanto ela é reutilizável. Webhooks usam o solicitante do monitoramento que originou o callback, não o de uma consulta posterior. Sem contexto autorizado, retornar indisponibilidade.
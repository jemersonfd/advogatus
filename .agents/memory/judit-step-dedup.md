---
name: Deduplicação de etapas Judit
description: Regra para evitar eventos visualmente duplicados retornados pela Judit.
---

Eventos Judit com o mesmo texto visual normalizado dentro do mesmo minuto devem ser apresentados e persistidos como uma única etapa. Ocorrências em minutos diferentes permanecem distintas.

Em fases `EXPEDIDO(A) INTIMAÇÃO A(O) ...` ou `EXPEDIDO(A) NOTIFICAÇÃO A(O) ...`, o destinatário não diferencia a fase: mantenha uma ocorrência de cada tipo por minuto.

**Why:** a Judit pode devolver `step_id` distintos para o mesmo ato com segundos diferentes dentro do mesmo minuto. Para o usuário, esses registros são duplicatas; ele definiu o minuto como limite objetivo. Também definiu que movimentos devem ter título, com subtítulo como fallback, e sem descrição exibida.

**How to apply:** consolide os candidatos antes da persistência e compare com o hash legado baseado em `step_id`. Em cada sincronização, aplique também a deduplicação aos movimentos armazenados e mova documentos antes de remover redundâncias. Use título e depois subtítulo; não preencha nem exiba descrição. Preserve descrições históricas no banco sem pedido explícito para apagá-las.
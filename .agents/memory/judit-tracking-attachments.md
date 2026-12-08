---
name: Monitoramento Judit e anexos
description: Regras de custo, horário e associação de documentos para o tracking processual da Judit.
---

O monitoramento Judit é opcional e ativado manualmente em cada processo. Quando ativo, executa uma vez por dia, às 02:00 em America/Recife, sempre solicitando anexos. Não existe cron geral de carga processual.

**Why:** consultas Judit são caras; o usuário rejeitou ativação automática ou em massa. A carga ocorre no cadastro inicial, no webhook de um tracking escolhido ou quando forçada manualmente. Anexos frequentemente não têm `step_id`.

**How to apply:** nunca ative tracking em massa ou no cadastro. Exponha ativar/desativar por processo. Associe anexos pelo `step_id` ou pelo andamento temporalmente mais próximo e deduplique pelo `attachment_id`.

Anexos podem aparecer na resposta com `status: pending` antes de o PDF existir no endpoint de download, que nesse intervalo responde `ATTACHMENT_NOT_FOUND`. Trate como processamento pendente e reutilize o mesmo request, sem iniciar nova captura. Processos sem responsável devem usar um usuário interno do mesmo escritório como registrador técnico do arquivo.
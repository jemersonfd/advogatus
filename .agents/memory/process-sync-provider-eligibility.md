---
name: Process sync provider eligibility
description: Regra de elegibilidade e proveniência para sincronização DataJud e Judit.
---

# Elegibilidade e escolha da fonte

DataJud só pode consultar números cujo CNJ produza um alias de tribunal mapeado. Já a Judit aceita qualquer número CNJ normalizado, sem depender desse alias. Resolva a fonte no servidor nesta ordem: exceção salva no processo, preferência salva no cliente e, para clientes sem fonte definida, DataJud. O padrão do escritório só se aplica aos processos sem cliente vinculado. Clientes com fonte Judit explícita preservam essa escolha.

**Why:** A Judit é uma API paga; a escolha precisa ser previsível e não pode ligar consultas recorrentes como efeito colateral de alterar um cliente ou processo.

**How to apply:** Nunca aceite a fonte de sincronização enviada pelo navegador: derive-a dos valores persistidos. Faça somente a consulta avulsa pedida por sincronização manual ou por criação/mudança relevante do processo; não sincronize em massa quando a preferência do cliente mudar. Importações em lote são gravações locais: não chamam DataJud/Judit nem ativam monitoramento. Novos clientes e clientes sem fonte definida usam DataJud, sem sobrescrever escolhas Judit explícitas; processos sem cliente ainda herdam o padrão do escritório. Monitoramento Judit é uma assinatura diária irreversível, ativada apenas por ação por processo e confirmação explícita de custo/permanência. A preferência do cliente é só padrão para novos processos; desmarcá-la não afeta monitoramentos existentes. Se a fonte do cliente mudar, fixe processos monitorados herdados em uma exceção explícita Judit; nunca desligue o tracking. Bloqueie alteração do CNJ ou saída da fonte Judit enquanto ativo. Mantenha alias obrigatório somente para DataJud, proveniência separada de campos legados e fonte na chave de deduplicação; ao substituir steps, preserve steps manuais e falhe se houver documento anexado.

No cadastro de processo, o título é informado manualmente; não consulte DataJud ou Judit para sugeri-lo ao digitar o CNJ.

**Why:** o usuário cancelou a sugestão automática pelo DataJud após a consulta falhar.

**How to apply:** mantenha o campo de título editável, sem disparar chamadas a provedores durante a digitação do número.
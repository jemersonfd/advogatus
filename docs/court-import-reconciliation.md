# Importação CSV com conciliação por CNJ

A tela autenticada **Processos → Importar Lote** usa conciliação no mesmo escritório.
Não há constraint global de unicidade do CNJ nem fusão destrutiva de processos.

## Prévia e decisão

- CNJ normalizado ausente no escritório e nas linhas anteriores: novo caso.
- CNJ e grau conhecidos iguais, com destino único: complementar o registro existente.
- Grau diferente conhecido: nova tramitação, agrupada ao caso em abas.
- Grau ausente ou múltiplos destinos possíveis: escolha explícita antes de validar.
- Linhas anteriores do arquivo podem ser destinos; são resolvidas pelo recibo do mesmo lote,
  inclusive quando estão em outro pequeno lote de cinco linhas.
- O grau estruturado tem prioridade sobre o legado do provedor.
- Destinos de outro CNJ/escritório e referência a linha posterior/excluída são rejeitados.

Complementar mantém os valores já preenchidos (inclusive `false` e zero), IDs, cliente principal,
documentos, visibilidade e relações existentes. Acrescenta responsáveis validados e dados ausentes.
Não troca automaticamente responsáveis, clientes ou perfis. Internos/externos e partes continuam
sujeitos ao matching e às resoluções explícitas da prévia.

Movimentações usam comparação exata com multiplicidade: se a fonte traz duas ocorrências
iguais, duas são mantidas; uma nova importação equivalente não acrescenta outras duas.
Assuntos, prioridades, audiências, partes e representações equivalentes são reaproveitados.
Datas BRT e valores Decimal continuam passando pelo parser/validação originais.

## Segurança e retomada

As decisões e a topologia do arquivo entram nos tokens assinados e vinculados à sessão.
Cada registro usa transação e lock do escritório; o destino é revalidado no estado atual.
Recibos de `ProcessTransferReceipt` registram digest e IDs atomicamente com os dados.
Repetir o mesmo pequeno lote retoma os recibos, não cria outra tramitação.
Um novo caso concorrente invalida uma intenção `NEW` antiga, em vez de duplicar o caso.

Prévia nova habilita a conciliação. Tokens antigos ainda válidos preservam o comando original
para não mudar o significado de uma retomada que já começou.

## Limites operacionais

- CSV não transporta documentos, vínculos de clientes nem ajustes exclusivos de desenvolvimento.
- Não há consultas a provedores, monitoramento, notificações ou agenda implícitos.
- A versão e as migrações precisam estar no ambiente de destino antes de importar por sua UI.
- Não executar scripts de migração/DDL manuais em produção.

## Verificação

- `src/lib/process-court-reconciliation.test.ts`: fixtures isoladas, rollback, concorrência,
  preservação, isolamento, grades desconhecidas e referências entre pequenos lotes.
- `scripts/validate-court-reconciliation-browser.mjs`: login real de desenvolvimento, CSV sintético,
  confirmação pela UI, repetição sem duplicação, upload de 204 linhas / aproximadamente 2,75 MB
  somente em prévia, conferência responsiva e limpeza garantida em `finally`.
- Não usar o roteiro antigo de UI que esperava dois processos independentes para CNJ repetido
  como aceite deste modo de conciliação; seu contrato é o importador histórico.

---
name: Transferência seletiva de processos para produção
description: Regras aprovadas para conciliar processos entre desenvolvimento e produção sem substituir dados existentes.
---

A transferência deve abranger somente processos vinculados ao responsável explicitamente selecionado pelo usuário, não todos os processos do escritório. Todos os processos preexistentes no destino devem ser preservados.

**Why:** Os ambientes têm conjuntos diferentes, clientes e permissões próprios. Mesmo escritório e mesmo CNJ não garantem equivalência de registros ou de instância.

**How to apply:** Refazer a prévia em leitura antes da execução. Nesta transferência, o usuário determinou que CNJs iguais sejam considerados duplicados; usar CNJ normalizado dentro do escritório como chave de conciliação. A política escolhida é complementar produção preservando dados, não ignorar os coincidentes da origem. Preservar IDs, campos preenchidos e relações de produção; diferenças devem ser registradas, não sobrescritas silenciosamente. Isso não autoriza apagar tramitações nem impor unicidade global ao CNJ. Não copiar usuários, perfis, credenciais ou correções cadastrais de desenvolvimento sem autorização específica para produção. Inventário parcial não substitui backup restaurável. Separar atualização estrutural pelo fluxo de publicação da transferência dos dados; o diff estrutural não garante execução dos backfills de dados escritos em migrações Prisma.

O pacote aprovado deve permanecer completo, privado e imutável durante toda a execução e retomada. A comparação preserva produção; valores divergentes da origem continuam no pacote, não apenas no resumo dos conflitos.

**Why:** Reexportar dados ou mudar resoluções no meio do mesmo lote muda o significado do que já foi confirmado. Um resumo de campos divergentes não preserva os valores de origem nem substitui esse pacote.

**How to apply:** Vincular lote e decisões ao digest do pacote, manter o manifesto privado e não habilitar um executor de produção sem autenticação real, backup restaurável e verificação real dos arquivos.

## Importação direta como alternativa

O usuário decidiu preferir importar os CSVs diretamente em produção, com conciliação por CNJ e abas por instância, para evitar a transferência entre ambientes.

**Why:** Os arquivos originais permitem reconstruir os dados judiciais, mas não transportam documentos, vínculos de clientes ou ajustes exclusivos de desenvolvimento. Essa alternativa não equivale à transferência integral nem autoriza importar/publicar sem aprovação.

**How to apply:** Priorizar a prévia autenticada do importador para novos lotes. Não retomar o executor antigo de transferência por iniciativa própria; confirmar separadamente qualquer dado que só exista em desenvolvimento.

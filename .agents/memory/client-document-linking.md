---
name: Vínculo de clientes por documento
description: Vínculos por CPF/CNPJ, atualização automática pelo merge e preservação de clientes e fontes.
---

Ao vincular por CPF/CNPJ um processo que já tem outro cliente principal, preservar o principal e adicionar o novo cliente como interessado. A busca deve usar documento exato das partes do mesmo escritório.

**Why:** O usuário escolheu explicitamente adicionar como interessado, não transferir o processo. Posteriormente autorizou vínculos automáticos ao acionar o merge na tela de processos, sem aprovação individual.

**How to apply:** Não substituir vínculos existentes nem deduplicar registros pelo CNJ. O vínculo não deve provocar consultas pagas, ativar monitoramento ou trocar implicitamente a fonte efetiva do processo; se a nova herança alteraria a fonte, preservar a configuração anterior.

Na tela de processos, a busca de vínculos por documento deve exigir representação da própria parte por advogado interno elegível do mesmo escritório, não apenas responsável associado ao processo. A parte pode estar no polo ativo ou passivo.

**Why:** O usuário pediu que o escritório participe da representação do cliente para oferecer a vinculação pelo botão de setas cruzadas.

**How to apply:** Revalidar representação e escopo ao confirmar; advogado externo sozinho não comprova representação interna, e o botão não funde processos.

O mesmo botão de merge deve atribuir diretamente clientes compatíveis e fases identificáveis, sem prévia de aprovação por item. Fases preenchidas devem ser preservadas; documento compartilhado por vários clientes ou fase sem evidência suficiente permanece sem atribuição automática.

**Why:** O usuário pediu atribuição direta de clientes e fases pelo mesmo merge, não uma lista de sugestões a aprovar.

**How to apply:** Executar somente por ação explícita no botão, em lotes locais, sem consultas a provedores ou recorrência; não confundir autorização da atualização automática com autorização para adivinhar correspondências.

---
name: Retenção de responsabilidades ao gerir usuários
description: Regra de negócio para exclusão, transferência e mudança de perfil de usuários responsáveis por processos.
---

A gestão de usuários nunca redistribui processos automaticamente. Qualquer vínculo de responsabilidade deve ser ajustado explicitamente no processo antes de excluir o usuário, transferi-lo de escritório ou torná-lo inelegível. Isso vale mesmo quando há outros responsáveis no processo.

**Why:** O usuário exige preservar a responsabilidade e seus vínculos, sem substituição silenciosa por outro advogado nem exclusão em cascata.

**How to apply:** Novos caminhos de gestão de usuários, operações em lote e exclusões indiretas de escritório devem respeitar a mesma regra. Edições de nome/OAB e trocas USER↔MANAGER no mesmo escritório continuam permitidas; processos legados sem responsável não recebem atribuição automática.

A garantia de ao menos um responsável abrange também edições concorrentes. Uma corrida conhecida que possa deixar zero responsáveis faz parte da correção atual, não deve ser adiada como sugestão futura.

**Why:** O usuário explicitou que duas edições partindo de A+B, mantendo A e B respectivamente, não podem remover ambos ao aplicar diferenças calculadas anteriormente.

**How to apply:** Leia o estado e calcule os planos dentro da transação serializada do processo; revalide escopo e elegibilidade sob locks ordenados. Testes dessa garantia devem usar conexões independentes e comprovar espera real de locks, não apenas simular operações sequenciais.

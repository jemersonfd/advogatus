---
name: Credenciais PJe no Cofre Judit
description: Regras de segurança e elegibilidade para credenciais PJe associadas a advogados e processos.
---

Guardar localmente apenas uma referência estável e metadados não secretos. A senha PJe deve ser enviada diretamente ao Cofre Judit e nunca persistida, registrada em logs ou incluída em erros. Cada advogado usa uma credencial coringa (`system_name: "*"`) para manter uma linha por pessoa.

**Why:** O Cofre Judit foi escolhido como único custodiante da senha. O usuário determinou que consultas autenticadas usem exclusivamente a identidade do solicitante da sessão; responsáveis do processo não concedem autorização para usar suas credenciais.

**How to apply:** Revalidar solicitante, perfil, escritório e credencial própria antes de qualquer acesso Judit/PJe, inclusive cache. Sem credencial própria, retornar indisponibilidade clara; nunca trocar para outro responsável ou acesso público como fallback. Jobs devem receber o contexto autorizado persistido pela origem, sem inferir usuário pela consulta mais recente do processo. Consulta quente permanece exclusiva do solicitante que a criou; outro usuário autorizado pode consultar o cache independentemente, sem retomar aquela consulta nem criar cobrança duplicada.
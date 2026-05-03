# Jurídico Online — Plataforma de Gestão Jurídica

SaaS white-label para escritórios de advocacia brasileiros.

## Stack

- **Framework**: Next.js 16 (App Router, Turbopack)
- **ORM**: Prisma + PostgreSQL (Replit built-in)
- **Auth**: NextAuth v5 (strategy: JWT, 30 dias)
- **Estilos**: Tailwind CSS v4
- **Linguagem**: TypeScript
- **Package manager**: npm
- **Porta**: 5000

## Rodar localmente

```bash
npm run dev
```

## Regra crítica — quando NÃO reiniciar o servidor

> **NÃO reiniciar o servidor** para mudanças que envolvam apenas frontend:
> componentes React, estilos Tailwind, páginas do App Router, lógica de UI.
> O Turbopack (HMR) aplica essas mudanças automaticamente sem derrubar a sessão do usuário.
>
> **Reiniciar APENAS quando**:
> - Mudar `auth.ts` ou qualquer configuração do NextAuth
> - Alterar variáveis de ambiente / secrets
> - Instalar ou remover pacotes npm
> - Mudar arquivos de configuração raiz (`next.config.*`, `tailwind.config.*`, etc.)
> - Alterar `middleware.ts` / `proxy.ts`
>
> Reiniciar desnecessariamente derruba a sessão autenticada do usuário, forçando novo login.

## Paleta de cores da marca

Inspirada no design LegalPoint (teal-navy). Definida em `src/app/globals.css` via `@theme inline`.

| Token Tailwind  | Hex       | Uso                                         |
|-----------------|-----------|---------------------------------------------|
| `bg-brand`      | `#1a4f7e` | Botões primários, sidebar, CTAs             |
| `bg-brand-800`  | `#153f63` | Hover de botões primários                   |
| `bg-brand-600`  | `#1f5f97` | Focus ring / border de inputs               |
| `bg-brand-50`   | `#eaf4fc` | Acento de cards / table header              |

> Para adicionar uma nova cor, inclua `--color-brand-XXX: #hex` no bloco `@theme inline` do `globals.css` e reinicie o servidor (mudança de configuração).

## Variáveis de ambiente necessárias

- `AUTH_SECRET` — segredo para assinar tokens JWT do NextAuth (já configurado nos Secrets do Replit). **Também é a fonte da chave AES-256-GCM usada por `src/lib/crypto.ts`**, então rotacioná-lo invalidará segredos em repouso (hoje: chave DataJud por escritório).
- `DATABASE_URL` — string de conexão PostgreSQL (já configurada)
- `INTERNAL_CRON_TOKEN` — opcional; quando definido, libera o endpoint `GET /api/push/send-reminders` e `GET /api/pje/sync` para crons externos via header `x-cron-token`.
- `DATAJUD_API_KEY_DEFAULT` — opcional; chave pública do CNJ usada como fallback quando o escritório ainda não cadastrou a sua em Configurações → Integração PJe.

## Sessão de autenticação

A sessão usa JWT com **30 dias de validade**. O cookie `next-auth.session-token` é configurado com `maxAge: 30 dias` explícito, para **persistir entre reinicios do servidor de desenvolvimento** sem exigir novo login.

> Regra importante: nunca remover o `maxAge` do cookie em `src/auth.ts`, senão a sessão vira cookie de sessão (some ao fechar o browser/reiniciar o servidor).

## Papéis (Roles)

| Role    | Descrição                                      |
|---------|------------------------------------------------|
| ADMIN   | Acesso total (multi-empresa)                   |
| MANAGER | Gestor — acesso restrito à própria empresa     |
| USER    | Advogado/colaborador                           |
| CLIENT  | Cliente do escritório (login sem e-mail)       |

## Estrutura de pastas relevante

```
prisma/
  schema.prisma       # Schema do banco (Task + TaskAssignee adicionados)
  seed.ts             # Seed com contas demo
src/
  app/
    actions/          # Server actions (auth, users, clients, agenda, tasks, documents, contracts, agreements)
    dashboard/        # Páginas protegidas
      tarefas/        # Quadro Kanban de tarefas
      documentos/     # Módulo de documentos (upload, download, rename, delete)
      clientes/[id]/  # Hub + 6 subrotas standalone (dados, contatos, documentos, contratos, acordo-financeiro, processos)
  components/
    agenda/           # office-agenda.tsx — componente principal da agenda
    crud/             # users-crud, clients-crud, documents-crud, contracts-crud, agreements-crud
    dashboard/        # dashboard-shell.tsx (sidebar + layout)
    kanban/           # kanban-board.tsx — quadro Kanban de tarefas
  auth.ts             # Configuração NextAuth
  lib/
    roles.ts          # Enum de roles e helpers
```

## Funcionalidades implementadas

- **Agenda compartilhada** — CalendarEvent model, views Dia/Semana/Mês, drag-and-drop
- **Quadro Kanban** — Task + TaskAssignee models, 5 colunas fixas (PLANNED→READY→IN_PROGRESS→IN_REVIEW→DONE), drag-and-drop HTML5, filtro por responsável, permissões por role
- **Página de login por slug** — cada Company pode ter `slug String? @unique`; a rota dinâmica `src/app/[slug]/page.tsx` renderiza uma página de login branded
- **Módulo de Documentos** — model `Document` (id, name, objectKey, mimeType, size, companyId, uploadedById); upload via presigned URL para Replit Object Storage (sidecar GCS); download via URL assinada; renomear (inline); excluir (soft confirm + remoção do bucket). Visível para MANAGER/USER/CLIENT (ADMIN plataforma não tem empresa). `src/lib/object-storage.ts` adapta o blueprint Express para Next.js App Router.
- **Módulo de Salas** — model `Room` (id, name, companyId); CRUD completo (criar/editar/excluir inline); visível para MANAGER/ADMIN/USER; page em `/dashboard/salas`.
- **Configuração de colunas do Kanban** — model `KanbanColumn` (companyId, status, label, hidden); MANAGER/ADMIN podem renomear e ocultar colunas por empresa via modal de engrenagem no cabeçalho do quadro; mínimo de 2 colunas visíveis; aviso quando há tarefas em colunas ocultas.
- **E-mail para MANAGER** — configuração de SMTP/Gmail OAuth2 agora acessível para MANAGER (restrita à própria empresa); ADMIN continua vendo seletor de empresa; `EmailConfigForm` aceita prop `canSelectCompany`; acesso movido de `isAdmin` para `canCustomizeTheme`.
- **Contratos & Acordos Financeiros** — `Contract` agora guarda apenas dados jurídicos (nome, data inicial, documento opcional). Os dados financeiros (valor total, entrada, parcelas) ficam em `FinancialAgreement` + `AgreementInstallment`, ligados ao contrato via `ContractAgreement` (M2M — um acordo cobre vários contratos e o mesmo contrato pode compor vários acordos). Detalhe do cliente tem 6 abas: Dados, Contatos, Documentos, Contratos, **Acordo Financeiro** (`/dashboard/clientes/[id]/acordo-financeiro`) e **Processos** (`/dashboard/clientes/[id]/processos`). A aba Processos é somente leitura (lista `Process` cujo `clientId` é o cliente), com link para `/dashboard/processos/[id]` para edição completa. Componente: `src/components/dashboard/client-processes-panel.tsx`. A tela de Contratos exibe os acordos vinculados como badges (somente leitura). Server actions: `src/app/actions/agreements.ts` (createAgreement/updateAgreement/deleteAgreement) e `contracts.ts` (sem campos financeiros). Helper de geração de parcelas em `src/lib/installments.ts`.

  > **Migração de dados**: a fonte canônica é `prisma/migrations/20260428000000_financial_agreements/migration.sql` — cria as 3 tabelas, copia dados do Contract antigo (em bloco PL/pgSQL idempotente, no-op em DBs novos) e dropa as colunas/tabela antigas. O arquivo `scripts/migrate-contracts-to-agreements.ts` está **arquivado** (não execute) — só serviu de primeira passada no dev e referencia campos hoje removidos.

- **Integração MNI (Modelo Nacional de Interoperabilidade — Resolução CNJ 185/2013)** — Fase 1 (homologação): UI completa para cadastrar credenciais por tribunal e enfileirar operações por processo. Modelos: `MniCredential` (unique `[companyId, tribunalAlias]`, com `authType` CERT_A1|USER_PASS, `endpointUrl`, `username`, `passwordEnc` cifrado AES-256-GCM via `src/lib/crypto.ts`, metadados do certificado `certFileName`/`certFingerprint`/`certValidUntil` — **binário .pfx não é armazenado**), `MniOperation` (audit trail por processo: tipos `CONSULT_FULL|PETITION|ATTACH|FETCH_INTIMATIONS|ACK_INTIMATION`, status `QUEUED|RUNNING|SUCCESS|FAILED`) e `MniIntimation` (status `PENDING|READ|ACKNOWLEDGED|EXPIRED`). Server actions em `src/app/actions/mni.ts` validam permissões (ADMIN/MANAGER cadastram credenciais; ADMIN/MANAGER/USER operam; CLIENT bloqueado), exigem credencial cadastrada para o `tribunalAlias` do processo + CNJ válido, e enfileiram operações com mensagem amigável (constante `MNI_PENDING_MESSAGE`). Telas: seção MNI no `/dashboard/configuracoes/pje` (`MniCredentialsManager` com modal de cadastro/edição por tribunal, lista curada em `MNI_TRIBUNAIS` cobrindo TJ/TRF/TRT/TST, endpoints WSDL sugeridos em `DEFAULT_MNI_ENDPOINT`); painel `MniProcessPanel` no detalhe do processo (após `DatajudSyncCard`) com botões de consulta completa, nova petição, juntada de documento e atualização de intimações + lista de intimações com ações "Marcar como lida" / "Dar ciência" + histórico das últimas 15 operações. Migration `20260503020000_mni_integration`. Fase 2 (a fazer): cliente SOAP real por tribunal e worker que consome `MniOperation` enfileiradas.
- **Integração DataJud (CNJ)** — consulta automática de processos via API Pública do CNJ (https://datajud-wiki.cnj.jus.br) **fundida no model `Process`** (não há mais entidade `PjeProcess` separada). Qualquer processo cujo `number` seja um CNJ válido recebe automaticamente o campo `tribunalAlias` (calculado por `parseCnj` em `src/lib/datajud.ts`) e passa a ser elegível para sincronização periódica. A capa cacheada (`pjeClasse`, `pjeAssuntos`, `pjeOrgaoJulgador`, `pjeGrau`, `pjeFormato`, `pjeSistema`, `pjeNivelSigilo`, `pjeDataAjuizamento`) e o agendamento (`lastDatajudSyncAt`, `lastDatajudError`, `nextDatajudSyncAt`) ficam no próprio `Process`. As movimentações importadas são gravadas como `ProcessStep` com `source = "DATAJUD"`, `externalCode` (código CNJ) e `externalHash` (SHA-256 de `codigo|nome|dataHora` para dedup, garantido por índice único parcial `WHERE externalHash IS NOT NULL`). `Company.datajudApiKey` armazena a chave do escritório cifrada com AES-256-GCM; `DATAJUD_API_KEY_DEFAULT` é o fallback. Lógica central em `src/lib/datajud-sync.ts` (`runDatajudSyncForProcess`). **Trigger automático** no `createProcess`/`updateProcess` (em `src/app/actions/processes.ts`): se o número for CNJ válido, dispara `runDatajudSyncForProcess` em fire-and-forget após salvar; se o CNJ mudou no update, reseta `nextDatajudSyncAt`. **Cron** `GET /api/pje/sync` (autorizado por `INTERNAL_CRON_TOKEN` ou ADMIN logado) processa em lotes de 50 todos os `Process` com `tribunalAlias != null`, status `ACTIVE` e `nextDatajudSyncAt` vencido, respeitando a **janela de silêncio 22h–06h America/Sao_Paulo** (`?force=1` ignora a janela apenas para ADMIN; cadência alvo: 2h fora da janela). **Sync manual** via `POST /api/pje/sync/[id]` (botão "Sincronizar agora" no novo bloco "Sincronização DataJud" do detalhe do processo). **Notificações**: `Notification` tipo `PJE_MOVEMENT` para responsáveis + cliente vinculado quando há novidades; e-mail best-effort para todos via `sendCompanyEmail` (não filtra `notificationsEnabled` — informação operacional). **Visibilidade seletiva**: `ProcessStep.visibleToClient` (default `true` para steps DATAJUD, `false` para manuais) controla exibição no portal do cliente; toggle pelo "olho" usa a server action existente `toggleStepVisibility`. **Steps DATAJUD são read-only** no detalhe (sem botões editar/excluir — sobrescritos a cada sync), apenas o toggle de visibilidade fica disponível. **Telas**: Configurações → Integração PJe (`/dashboard/configuracoes/pje`) mantém o cadastro/limpeza da chave; **NÃO existe mais** `/dashboard/processos-pje` nem `/dashboard/cliente/processos-pje` — toda a experiência foi unificada em `/dashboard/processos[/cliente]`. Cliente CLIENT vê DATAJUD steps marcados como visíveis dentro do mesmo `client-process-view`, sem botões. Migration `20260502120000_merge_pje_into_process` faz `DROP TABLE` das três tabelas PJe (decisão de produto: dados antigos NÃO migrados — começamos limpos) e estende `Process`/`ProcessStep`.

  > **Notas de segurança**:
  > - A chave do DataJud é cifrada antes de ir ao banco. O resto dos segredos legados (ex.: `EmailConfig.smtpPassword`) continuam em texto puro — TODO: migrar para `encryptSecret`/`decryptSecret`.
  > - O `runSyncForProcess` agenda `nextSyncAt = now+2h` após qualquer execução (sucesso ou falha), respeitando a cadência alvo de 2h. O cron processa lotes de até 50 processos por chamada.
  > - O endpoint `_search` do DataJud é público (read-only), mas a chave pode ser revogada pelo CNJ a qualquer momento — a UI tem instruções para o sócio reatualizar a chave a partir da wiki.

## Contas demo (senha: `senha123`)

| Login          | Role    | E-mail               |
|----------------|---------|----------------------|
| admin          | ADMIN   | admin@advocatus.app  |
| socio          | MANAGER | —                    |
| advogado       | USER    | —                    |
| cliente.alpha  | CLIENT  | (sem e-mail)         |

## Estratégia de migrações

O projeto utiliza `prisma migrate` com provider **postgresql**. Em 10/04/2026, os arquivos de migração sqlite legados foram substituídos por um único baseline postgresql:

- `prisma/migrations/20260410000000_baseline_postgresql/migration.sql` — captura o schema completo até kanban
- `prisma/migrations/20260410000001_company_slug/migration.sql` — ADD COLUMN slug + unique index em Company
- O banco é sincronizado via `prisma db push`; migrações registradas com `prisma migrate resolve --applied`

**Para novos ambientes (deploy, CI):** o comando de build do `.replit` já executa automaticamente `npm ci && npx prisma migrate deploy && npm run build`. As migrações são aplicadas ao banco de produção a cada deploy antes do Next.js ser compilado.

**Script `build` do `package.json`:** apenas `next build`. O `prisma generate` roda via `postinstall` durante o `npm ci`, e as migrações SQL via `prisma migrate deploy` no comando de build do `.replit`.

## Permissões no Kanban

| Role    | Criar/editar/excluir | Mover status |
|---------|----------------------|--------------|
| ADMIN   | Qualquer empresa     | Qualquer     |
| MANAGER | Só própria empresa   | Qualquer     |
| USER    | Não permitido        | Só cards próprios |
| CLIENT  | Não permitido        | Não permitido |

## Convenções de código

- Usar `write` (não `edit`) para arquivos com template literals, para evitar falhas de substituição.
- `revalidatePath` deve ser chamado em todas as server actions que alteram dados.
- E-mail é obrigatório para MANAGER e USER; opcional apenas para CLIENT.
- MANAGER só enxerga dados da própria empresa; ADMIN enxerga tudo.
- Server actions do Kanban: nunca confiar no `companyId` do form; sempre buscar do banco.
- Filtros multi-tenant: queries do portal do cliente sempre devem combinar `clientId` E `companyId` (defesa em profundidade).

## Portal do cliente (role CLIENT)

- `/dashboard` para CLIENT renderiza `ClientPortalShell` (hub) com 7 cards: Dados, Contatos, Documentos, Contratos, Financeiro, Processos, Conta.
- Sub-rotas em `src/app/dashboard/cliente/{dados,contatos,documentos,contratos,financeiro}/` — todas read-only, com `requireSession` + `role===CLIENT` + filtro `clientId+companyId`.
- Card "Processos" → `/dashboard/processos/cliente`. Card "Conta" → `/dashboard/perfil`.
- Sidebar inteiro é ocultado para CLIENT (incluindo o botão hambúrguer no mobile) — toda navegação acontece via cards do hub. Em cada subtela (e em `/dashboard/perfil`), o `ClientPortalSectionHeader` fornece o link "Voltar para o início".
- `/api/documents/download`: para CLIENT, exige `doc.clientId === session.user.id` além do `companyId` (evita IDOR intra-tenant).

## Documentos por movimentação (ProcessStep)

- Modelo `ProcessStepDocument` (id, stepId→ProcessStep cascade, name, objectKey, fileUrl, mimeType, size, uploadedById, createdAt). Migration `20260503000000_process_step_documents`.
- Clicar em qualquer movimentação na timeline (escritório ou portal do cliente) abre o `StepDetailModal` com 2 abas: "Dados da Movimentação" e "Documentos".
- Upload/exclusão: somente ADMIN/MANAGER/USER da empresa do processo. CLIENT recebe 403 nos endpoints de upload/delete.
- Download: ADMIN global; MANAGER/USER por empresa; CLIENT só baixa se for `process.clientId` AND a etapa estiver `visibleToClient=true`.
- Endpoints: `POST /api/process-steps/[stepId]/documents/request-url` (presigned PUT), `GET /api/process-step-documents/[id]` (presigned download), `DELETE /api/process-step-documents/[id]`. Server action `saveStepDocument` cria o registro após o PUT presigned terminar.
- Documentos podem ser anexados também a etapas DATAJUD (são metadados extras do escritório, não são sobrescritos pelo sync CNJ).

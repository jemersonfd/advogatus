# Advocatus — Plataforma de Gestão Jurídica

SaaS white-label para escritórios de advocacia brasileiros.

## Stack

- **Framework**: Next.js 16 (App Router, Turbopack)
- **ORM**: Prisma + PostgreSQL (Replit built-in)
- **Auth**: NextAuth v5 (strategy: JWT, 30 dias)
- **Estilos**: Tailwind CSS v4
- **Linguagem**: TypeScript
- **Package manager**: npm
- **Diretório da app**: `web/`
- **Porta**: 5000

## Rodar localmente

```bash
cd web && npm run dev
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

Inspirada no design LegalPoint (teal-navy). Definida em `web/src/app/globals.css` via `@theme inline`.

| Token Tailwind  | Hex       | Uso                                         |
|-----------------|-----------|---------------------------------------------|
| `bg-brand`      | `#192d3b` | Botões primários, nav ativa, CTAs           |
| `bg-brand-800`  | `#142431` | Hover de botões primários                   |
| `bg-brand-600`  | `#26435a` | Focus ring / border de inputs               |
| `bg-brand-50`   | `#edf4f8` | Fundo de páginas (login, dashboard)         |

> Para adicionar uma nova cor, inclua `--color-brand-XXX: #hex` no bloco `@theme inline` do `globals.css` e reinicie o servidor (mudança de configuração).

## Variáveis de ambiente necessárias

- `AUTH_SECRET` — segredo para assinar tokens JWT do NextAuth (já configurado nos Secrets do Replit)
- `DATABASE_URL` — string de conexão PostgreSQL (já configurada)

## Sessão de autenticação

A sessão usa JWT com **30 dias de validade**. O cookie `next-auth.session-token` é configurado com `maxAge: 30 dias` explícito, para **persistir entre reinicios do servidor de desenvolvimento** sem exigir novo login.

> Regra importante: nunca remover o `maxAge` do cookie em `web/src/auth.ts`, senão a sessão vira cookie de sessão (some ao fechar o browser/reiniciar o servidor).

## Papéis (Roles)

| Role    | Descrição                                      |
|---------|------------------------------------------------|
| ADMIN   | Acesso total (multi-empresa)                   |
| MANAGER | Gestor — acesso restrito à própria empresa     |
| USER    | Advogado/colaborador                           |
| CLIENT  | Cliente do escritório (login sem e-mail)       |

## Estrutura de pastas relevante

```
web/
  prisma/
    schema.prisma       # Schema do banco
    seed.ts             # Seed com contas demo
  src/
    app/
      actions/          # Server actions (auth, users, clients, agenda…)
      dashboard/        # Páginas protegidas
    components/
      agenda/           # office-agenda.tsx — componente principal da agenda
      crud/             # users-crud.tsx, clients-crud.tsx
      dashboard/        # dashboard-shell.tsx (sidebar + layout)
    auth.ts             # Configuração NextAuth
    lib/
      roles.ts          # Enum de roles e helpers
```

## Contas demo (senha: `senha123`)

| Login          | Role    | E-mail               |
|----------------|---------|----------------------|
| admin          | ADMIN   | admin@advocatus.app  |
| socio          | MANAGER | —                    |
| advogado       | USER    | —                    |
| cliente.alpha  | CLIENT  | (sem e-mail)         |

## Convenções de código

- Usar `write` (não `edit`) para arquivos com template literals, para evitar falhas de substituição.
- `revalidatePath` deve ser chamado em todas as server actions que alteram dados.
- E-mail é obrigatório para MANAGER e USER; opcional apenas para CLIENT.
- MANAGER só enxerga dados da própria empresa; ADMIN enxerga tudo.

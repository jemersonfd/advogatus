# Jurídico Online

SaaS white-label para escritórios de advocacia brasileiros, oferecendo gestão jurídica completa.

## Run & Operate

- Run: `npm run dev`
- Build: `npm run build` (executed automatically by Replit's `.replit` config)
- Typecheck: _Populate as you build_
- Codegen: `npx prisma generate` (runs via `postinstall`)
- DB Push: `npx prisma migrate deploy` (runs via Replit's `.replit` config)

**Environment Variables:**
- `AUTH_SECRET`: Used for NextAuth JWT and AES-256-GCM encryption in `src/lib/crypto.ts`.
- `DATABASE_URL`: PostgreSQL connection string.
- `INTERNAL_CRON_TOKEN`: Optional, enables cron endpoints `/api/push/send-reminders` and `/api/pje/sync`.
- `DATAJUD_API_KEY_DEFAULT`: Optional, fallback CNJ public key.

**Server Restart Rule:**
- **DO NOT restart** for frontend changes (React components, Tailwind styles, App Router pages, UI logic) due to Turbopack HMR.
- **Restart ONLY when:** `auth.ts` or NextAuth config changes, env vars/secrets change, npm packages are installed/removed, root config files change, or `middleware.ts`/`proxy.ts` change.

## Stack

- **Framework**: Next.js 16 (App Router, Turbopack)
- **Runtime**: Node.js (via Next.js)
- **ORM**: Prisma
- **Database**: PostgreSQL
- **Auth**: NextAuth v5 (JWT, 30-day validity)
- **Styling**: Tailwind CSS v4
- **Language**: TypeScript
- **Package Manager**: npm
- **Build Tool**: Next.js (Turbopack)

## Where things live

- `prisma/schema.prisma`: Database schema.
- `prisma/seed.ts`: Demo accounts seed.
- `src/app/actions/`: Server actions for various modules (auth, users, clients, agenda, tasks, documents, contracts, agreements, MNI, processes).
- `src/app/dashboard/`: Protected pages and features.
  - `tarefas/`: Kanban board.
  - `documentos/`: Document management module.
  - `clientes/[id]/`: Client detail hub with sub-routes.
- `src/components/`: Reusable UI components.
  - `agenda/office-agenda.tsx`: Main agenda component.
  - `kanban/kanban-board.tsx`: Kanban board component.
- `src/auth.ts`: NextAuth configuration.
- `src/lib/roles.ts`: User roles enumeration and helpers.
- `src/lib/crypto.ts`: AES-256-GCM encryption utilities.
- `src/lib/object-storage.ts`: Object storage integration (Replit Object Storage via GCS).
- `src/lib/datajud-sync.ts`: DataJud synchronization logic.
- `src/app/globals.css`: Tailwind CSS configuration and brand color palette.

## Architecture decisions

- **Tenant Isolation**: Manager roles are restricted to their own company's data. ADMIN has global access. Client portal queries combine `clientId` and `companyId` for defense in depth.
- **Secret Management**: `AUTH_SECRET` doubles as the AES encryption key for other sensitive data (e.g., DataJud API keys), simplifying key rotation.
- **DataJud Integration Model**: DataJud synchronization is directly integrated into the `Process` model, eliminating a separate `PjeProcess` entity for a unified process view.
- **Financial Agreements Abstraction**: Financial details are separated into `FinancialAgreement` and `AgreementInstallment` models, allowing flexible many-to-many relationships with legal `Contract` entities.
- **Optimized Server Actions**: `revalidatePath` is crucial for data consistency after server action mutations. Server actions for Kanban and client portal never trust `companyId` from form input, always validate against session.

## Product

- Shared agenda with multiple views and drag-and-drop.
- Kanban task board with custom columns, drag-and-drop, and role-based permissions.
- Branded login pages per company slug.
- Document management with upload/download, renaming, and deletion, integrated with Replit Object Storage.
- Room management (CRUD).
- Configurable Kanban columns per company.
- SMTP/Gmail OAuth2 email configuration for managers.
- Comprehensive client portal with read-only access to data, contacts, documents, contracts, financial agreements, and processes.
- Integration with MNI (Modelo Nacional de Interoperabilidade) for process operations and intimations.
- DataJud (CNJ) integration for automatic process synchronization, movement tracking, and client notifications, with configurable API keys.
- Document attachments for process movements.

## User preferences

- _Populate as you build_

## Gotchas

- To add a new brand color, update `src/app/globals.css` in the `@theme inline` block and restart the server.
- The `maxAge` of the `next-auth.session-token` cookie in `src/auth.ts` should not be removed, as it ensures session persistence.
- DataJud integration includes a silent window for sync (22h-06h America/Sao_Paulo); `?force=1` can bypass this for ADMINs.
- `ProcessStep` documents are read-only for DataJud steps; editing/deleting only applies to office-generated documents.

## Pointers

- [Next.js Documentation](https://nextjs.org/docs)
- [Prisma Documentation](https://www.prisma.io/docs)
- [NextAuth.js Documentation](https://next-auth.js.org/docs)
- [Tailwind CSS Documentation](https://tailwindcss.com/docs)
- [DataJud CNJ API Wiki](https://datajud-wiki.cnj.jus.br)
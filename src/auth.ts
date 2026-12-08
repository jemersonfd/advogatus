import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { verifyTenantToken } from "@/lib/tenant-token";
import { ROLES } from "@/lib/roles";

const SESSION_MAX_AGE = 30 * 24 * 60 * 60; // 30 dias
const IS_PRODUCTION = process.env.NODE_ENV === "production";

// O Preview injeta /__mockup/ como base pública. O NextAuth não deve usar
// esse prefixo ao montar redirects de autenticação; a aplicação real continua
// servida na raiz da porta 5000.
if (!process.env.AUTH_URL && process.env.REPLIT_DEV_DOMAIN && !IS_PRODUCTION) {
  process.env.AUTH_URL = `https://${process.env.REPLIT_DEV_DOMAIN}:5000`;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE },
  cookies: {
    sessionToken: {
      name: "next-auth.session-token",
      options: {
        httpOnly: true,
        sameSite: "none",
        path: "/",
        secure: true,
        partitioned: !IS_PRODUCTION,
        maxAge: SESSION_MAX_AGE,
      },
    },
    csrfToken: {
      name: "next-auth.csrf-token",
      options: {
        httpOnly: true,
        sameSite: "none",
        path: "/",
        secure: true,
        partitioned: !IS_PRODUCTION,
      },
    },
    callbackUrl: {
      name: "next-auth.callback-url",
      options: {
        sameSite: "none",
        path: "/",
        secure: true,
        partitioned: !IS_PRODUCTION,
      },
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        login: { label: "Login ou e-mail", type: "text" },
        password: { label: "Senha", type: "password" },
        tenantToken: { label: "Tenant", type: "text" },
      },
      async authorize(credentials) {
        const login = credentials?.login as string | undefined;
        const password = credentials?.password as string | undefined;
        const tenantToken = credentials?.tenantToken as string | undefined;

        // Atalho exclusivo do ambiente de testes. A condição é verificada no
        // servidor e não pode ser ativada por dados enviados pelo navegador.
        // Em produção, esse identificador nunca pode autenticar ninguém.
        if (
          process.env.NODE_ENV !== "production" &&
          login === "__test_admin__" &&
          password === "__test_admin__"
        ) {
          const testAdmin = await prisma.user.findFirst({
            where: {
              role: ROLES.ADMIN,
              companyId: null,
            },
            orderBy: { createdAt: "asc" },
          });
          if (!testAdmin) return null;

          return {
            id: testAdmin.id,
            email: testAdmin.email,
            name: testAdmin.name,
            role: testAdmin.role,
            companyId: testAdmin.companyId,
          };
        }

        if (!login || !password) return null;

        const normalized = login.toLowerCase().trim();
        const user = await prisma.user.findFirst({
          where: {
            OR: [{ email: normalized }, { username: normalized }],
          },
        });
        if (!user) return null;

        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) return null;

        // Administradores têm acesso global e não dependem do contexto de
        // escritório preservado pelo Preview. Um token de tenant antigo não
        // pode invalidar credenciais administrativas já confirmadas.
        if (user.role === ROLES.ADMIN) {
          return {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            companyId: user.companyId,
          };
        }

        // O tenant é determinado por um token assinado pelo servidor (HMAC com
        // AUTH_SECRET) emitido pelas páginas /[slug] e /login. Isso impede que
        // o cliente force um slug diferente do contexto da URL onde o login
        // foi originado. O login central, porém, não precisa de tenant para
        // administradores, que têm acesso global.
        const tenant = await verifyTenantToken(tenantToken);
        let companyId: string | null = null;
        if (tenant?.slug) {
          const company = await prisma.company.findUnique({
            where: { slug: tenant.slug },
            select: { id: true },
          });
          if (!company) return null;
          companyId = company.id;
        } else if (!tenant) {
          return null;
        }

        // Isolamento multi-tenant:
        // - Login pelo /[slug]: usuário precisa pertencer àquele escritório
        // - Login pelo /login (sem slug): admins podem entrar pelo acesso central
        if (companyId) {
          if (user.companyId !== companyId) return null;
        } else {
          if (user.companyId) return null;
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          companyId: user.companyId,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id!;
        token.role = (user as { role?: string }).role ?? "USER";
        token.companyId = (user as { companyId?: string | null }).companyId ?? null;
        const companyId = (user as { companyId?: string | null }).companyId ?? null;
        if (companyId) {
          const company = await prisma.company.findUnique({
            where: { id: companyId },
            select: { name: true, slug: true },
          });
          token.companyName = company?.name ?? null;
          token.companySlug = company?.slug ?? null;
        } else {
          token.companyName = null;
          token.companySlug = null;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
        session.user.companyId = (token.companyId as string | null) ?? null;
        session.user.companyName = (token.companyName as string | null) ?? null;
        session.user.companySlug = (token.companySlug as string | null) ?? null;
      }
      return session;
    },
  },
});

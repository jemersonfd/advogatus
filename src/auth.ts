import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { verifyTenantToken } from "@/lib/tenant-token";

const SESSION_MAX_AGE = 30 * 24 * 60 * 60; // 30 dias

// Fixa a URL base do NextAuth para a porta 5000, evitando que o proxy do
// Replit (/__mockup/) seja detectado automaticamente via x-forwarded-prefix.
// Em produção não aplicamos essa fixação — o NextAuth usa o host da requisição
// (trustHost: true) e o domínio .replit.app é resolvido corretamente.
if (!process.env.AUTH_URL && process.env.REPLIT_DEV_DOMAIN && process.env.NODE_ENV !== "production") {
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
      },
    },
    callbackUrl: {
      name: "next-auth.callback-url",
      options: {
        sameSite: "none",
        path: "/",
        secure: true,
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
        if (!login || !password) return null;

        // O tenant é determinado por um token assinado pelo servidor (HMAC com
        // AUTH_SECRET) emitido pelas páginas /[slug] e /login. Isso impede que
        // o cliente force um slug diferente do contexto da URL onde o login
        // foi originado.
        const tenant = await verifyTenantToken(tenantToken);
        if (!tenant) return null;
        const slug = tenant.slug;

        // Resolve a empresa do slug (quando vier). Se vier slug e ele não existir,
        // rejeita sem revelar nada.
        let companyId: string | null = null;
        if (slug) {
          const company = await prisma.company.findUnique({
            where: { slug },
            select: { id: true },
          });
          if (!company) return null;
          companyId = company.id;
        }

        const normalized = login.toLowerCase().trim();
        const user = await prisma.user.findFirst({
          where: {
            OR: [{ email: normalized }, { username: normalized }],
          },
        });
        if (!user) return null;

        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) return null;

        // Isolamento multi-tenant:
        // - Login pelo /[slug]: usuário precisa pertencer àquele escritório
        // - Login pelo /login (sem slug): só admin de plataforma (sem empresa)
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

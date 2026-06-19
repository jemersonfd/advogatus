(globalThis["TURBOPACK"] || (globalThis["TURBOPACK"] = [])).push(["chunks/[root-of-the-server]__04lt_ly._.js",
"[externals]/node:buffer [external] (node:buffer, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("node:buffer", () => require("node:buffer"));

module.exports = mod;
}),
"[externals]/node:async_hooks [external] (node:async_hooks, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("node:async_hooks", () => require("node:async_hooks"));

module.exports = mod;
}),
"[project]/ [middleware-edge] (unsupported edge import 'crypto', ecmascript)", ((__turbopack_context__, module, exports) => {

__turbopack_context__.n(__import_unsupported(`crypto`));
}),
"[project]/src/lib/prisma.ts [middleware-edge] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "prisma",
    ()=>prisma
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$prisma$2f$client$2f$default$2e$js__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/@prisma/client/default.js [middleware-edge] (ecmascript)");
;
const globalForPrisma = globalThis;
const prisma = globalForPrisma.prisma ?? new __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f40$prisma$2f$client$2f$default$2e$js__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__["PrismaClient"]({
    log: ("TURBOPACK compile-time truthy", 1) ? [
        "error",
        "warn"
    ] : "TURBOPACK unreachable"
});
if ("TURBOPACK compile-time truthy", 1) globalForPrisma.prisma = prisma;
}),
"[project]/src/lib/tenant-token.ts [middleware-edge] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "signTenantToken",
    ()=>signTenantToken,
    "verifyTenantToken",
    ()=>verifyTenantToken
]);
const TOKEN_TTL_MS = 30 * 60 * 1000;
const encoder = new TextEncoder();
function getSecret() {
    const s = process.env.AUTH_SECRET;
    if (!s) throw new Error("AUTH_SECRET não configurado");
    return s;
}
async function getKey() {
    return crypto.subtle.importKey("raw", encoder.encode(getSecret()), {
        name: "HMAC",
        hash: "SHA-256"
    }, false, [
        "sign",
        "verify"
    ]);
}
function toBase64Url(bytes) {
    const arr = new Uint8Array(bytes);
    let bin = "";
    for(let i = 0; i < arr.byteLength; i++)bin += String.fromCharCode(arr[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromBase64Url(s) {
    const padded = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
    const bin = atob(padded);
    const arr = new Uint8Array(bin.length);
    for(let i = 0; i < bin.length; i++)arr[i] = bin.charCodeAt(i);
    return arr;
}
async function signTenantToken(slug) {
    const normalized = (slug ?? "").trim().toLowerCase();
    const exp = Date.now() + TOKEN_TTL_MS;
    const payload = `${normalized}.${exp}`;
    const key = await getKey();
    const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
    return `${payload}.${toBase64Url(sig)}`;
}
async function verifyTenantToken(token) {
    if (!token) return null;
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [slug, expStr, sig] = parts;
    const exp = Number.parseInt(expStr, 10);
    if (!Number.isFinite(exp) || Date.now() > exp) return null;
    const key = await getKey();
    let ok = false;
    try {
        ok = await crypto.subtle.verify("HMAC", key, fromBase64Url(sig), encoder.encode(`${slug}.${exp}`));
    } catch  {
        return null;
    }
    if (!ok) return null;
    return {
        slug
    };
}
}),
"[project]/src/auth.ts [middleware-edge] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "auth",
    ()=>auth,
    "handlers",
    ()=>handlers,
    "signIn",
    ()=>signIn,
    "signOut",
    ()=>signOut
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2d$auth$2f$index$2e$js__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/node_modules/next-auth/index.js [middleware-edge] (ecmascript) <locals>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2d$auth$2f$providers$2f$credentials$2e$js__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/node_modules/next-auth/providers/credentials.js [middleware-edge] (ecmascript) <locals>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2d$auth$2f$node_modules$2f40$auth$2f$core$2f$providers$2f$credentials$2e$js__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next-auth/node_modules/@auth/core/providers/credentials.js [middleware-edge] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$bcryptjs$2f$index$2e$js__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/bcryptjs/index.js [middleware-edge] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$prisma$2e$ts__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/prisma.ts [middleware-edge] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$tenant$2d$token$2e$ts__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/lib/tenant-token.ts [middleware-edge] (ecmascript)");
;
;
;
;
;
const SESSION_MAX_AGE = 30 * 24 * 60 * 60; // 30 dias
// Fixa a URL base do NextAuth para a porta 5000, evitando que o proxy do
// Replit (/__mockup/) seja detectado automaticamente via x-forwarded-prefix.
// Em produção não aplicamos essa fixação — o NextAuth usa o host da requisição
// (trustHost: true) e o domínio .replit.app é resolvido corretamente.
if (!process.env.AUTH_URL && process.env.REPLIT_DEV_DOMAIN && ("TURBOPACK compile-time value", "development") !== "production") {
    process.env.AUTH_URL = `https://${process.env.REPLIT_DEV_DOMAIN}:5000`;
}
const { handlers, auth, signIn, signOut } = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2d$auth$2f$index$2e$js__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__$3c$locals$3e$__["default"])({
    trustHost: true,
    session: {
        strategy: "jwt",
        maxAge: SESSION_MAX_AGE
    },
    cookies: {
        sessionToken: {
            name: "next-auth.session-token",
            options: {
                httpOnly: true,
                sameSite: "none",
                path: "/",
                secure: true,
                maxAge: SESSION_MAX_AGE
            }
        },
        csrfToken: {
            name: "next-auth.csrf-token",
            options: {
                httpOnly: true,
                sameSite: "none",
                path: "/",
                secure: true
            }
        },
        callbackUrl: {
            name: "next-auth.callback-url",
            options: {
                sameSite: "none",
                path: "/",
                secure: true
            }
        }
    },
    pages: {
        signIn: "/login",
        error: "/login"
    },
    providers: [
        (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2d$auth$2f$node_modules$2f40$auth$2f$core$2f$providers$2f$credentials$2e$js__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__["default"])({
            name: "credentials",
            credentials: {
                login: {
                    label: "Login ou e-mail",
                    type: "text"
                },
                password: {
                    label: "Senha",
                    type: "password"
                },
                tenantToken: {
                    label: "Tenant",
                    type: "text"
                }
            },
            async authorize (credentials) {
                const login = credentials?.login;
                const password = credentials?.password;
                const tenantToken = credentials?.tenantToken;
                if (!login || !password) return null;
                // O tenant é determinado por um token assinado pelo servidor (HMAC com
                // AUTH_SECRET) emitido pelas páginas /[slug] e /login. Isso impede que
                // o cliente force um slug diferente do contexto da URL onde o login
                // foi originado.
                const tenant = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$tenant$2d$token$2e$ts__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__["verifyTenantToken"])(tenantToken);
                if (!tenant) return null;
                const slug = tenant.slug;
                // Resolve a empresa do slug (quando vier). Se vier slug e ele não existir,
                // rejeita sem revelar nada.
                let companyId = null;
                if (slug) {
                    const company = await __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$prisma$2e$ts__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__["prisma"].company.findUnique({
                        where: {
                            slug
                        },
                        select: {
                            id: true
                        }
                    });
                    if (!company) return null;
                    companyId = company.id;
                }
                const normalized = login.toLowerCase().trim();
                const user = await __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$prisma$2e$ts__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__["prisma"].user.findFirst({
                    where: {
                        OR: [
                            {
                                email: normalized
                            },
                            {
                                username: normalized
                            }
                        ]
                    }
                });
                if (!user) return null;
                const ok = await __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$bcryptjs$2f$index$2e$js__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__["default"].compare(password, user.passwordHash);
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
                    companyId: user.companyId
                };
            }
        })
    ],
    callbacks: {
        async jwt ({ token, user }) {
            if (user) {
                token.id = user.id;
                token.role = user.role ?? "USER";
                token.companyId = user.companyId ?? null;
                const companyId = user.companyId ?? null;
                if (companyId) {
                    const company = await __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$lib$2f$prisma$2e$ts__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__["prisma"].company.findUnique({
                        where: {
                            id: companyId
                        },
                        select: {
                            name: true,
                            slug: true
                        }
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
        async session ({ session, token }) {
            if (session.user) {
                session.user.id = token.id;
                session.user.role = token.role;
                session.user.companyId = token.companyId ?? null;
                session.user.companyName = token.companyName ?? null;
                session.user.companySlug = token.companySlug ?? null;
            }
            return session;
        }
    }
});
}),
"[project]/src/middleware.ts [middleware-edge] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "config",
    ()=>config,
    "default",
    ()=>__TURBOPACK__default__export__
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$auth$2e$ts__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/src/auth.ts [middleware-edge] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$esm$2f$api$2f$server$2e$js__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__$3c$locals$3e$__ = __turbopack_context__.i("[project]/node_modules/next/dist/esm/api/server.js [middleware-edge] (ecmascript) <locals>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$esm$2f$server$2f$web$2f$spec$2d$extension$2f$response$2e$js__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/esm/server/web/spec-extension/response.js [middleware-edge] (ecmascript)");
;
;
const __TURBOPACK__default__export__ = (0, __TURBOPACK__imported__module__$5b$project$5d2f$src$2f$auth$2e$ts__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__["auth"])((req)=>{
    const { pathname } = req.nextUrl;
    if (pathname.startsWith("/dashboard") && !req.auth) {
        const url = new URL("/login", req.nextUrl.origin);
        url.searchParams.set("callbackUrl", pathname);
        return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$esm$2f$server$2f$web$2f$spec$2d$extension$2f$response$2e$js__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__["NextResponse"].redirect(url);
    }
    return __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$esm$2f$server$2f$web$2f$spec$2d$extension$2f$response$2e$js__$5b$middleware$2d$edge$5d$__$28$ecmascript$29$__["NextResponse"].next();
});
const config = {
    matcher: [
        "/dashboard/:path*"
    ]
};
}),
]);

//# sourceMappingURL=%5Broot-of-the-server%5D__04lt_ly._.js.map
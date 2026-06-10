---
name: Next.js redirect() inside try/catch
description: redirect()/notFound() throw NEXT_REDIRECT — a try/catch swallows them and silently cancels the navigation
---

# redirect() must not be wrapped by a catch-all try/catch

`redirect()` and `notFound()` from `next/navigation` work by **throwing** a special
control-flow error (`NEXT_REDIRECT` / `NEXT_NOT_FOUND`). Next.js catches it higher up
to perform the navigation.

If you call `redirect()` inside a `try { ... } catch { ... }` whose catch swallows
errors, the catch eats the `NEXT_REDIRECT` and the redirect silently never happens —
the page just renders its fallback instead.

**Why:** This caused a custom-domain root redirect to fail in production even though
the header parsing and the Prisma lookup both worked perfectly (confirmed via a debug
endpoint). The DB returned the right slug but the redirect never fired.

**How to apply:** Do the fallible work (DB query, header parse) inside the try, store
the result in a variable, then call `redirect()` AFTER the try/catch block. Never put
`redirect()`/`notFound()` inside a try with a generic catch. If you must, re-throw
errors whose `digest` starts with `NEXT_REDIRECT`.

-- Corrige os CalendarEvent criados APÓS o deploy de 06/05/2026 (migration 20260506).
--
-- Contexto:
--   A migration 20260506 adicionou +3h aos eventos que já existiam no banco,
--   corrigindo o bug em que o formulário enviava a hora sem indicador de fuso e
--   o Node.js (UTC) a gravava como UTC em vez de BRT (UTC-3).
--
--   Porém, o fix no formulário (sufixo -03:00 no ISO string) foi incluído apenas
--   no deploy atual — não no deploy de 06/05. Portanto, eventos criados entre o
--   deploy de 06/05 e este deploy também foram gravados sem o offset BRT e precisam
--   da mesma correção de +3h.
--
--   Cutoff: 2026-05-06 16:41:39 UTC — momento em que a migration 20260506 rodou
--   em desenvolvimento (o ambiente mais cedo dos dois). Eventos criados a partir
--   deste instante não foram cobertos pela migration anterior.
--
-- Idempotência: a migration roda uma única vez via prisma migrate deploy; não há
-- risco de aplicação dupla sobre os eventos já corrigidos pela 20260506.

UPDATE "CalendarEvent"
SET "startAt" = "startAt" + INTERVAL '3 hours',
    "endAt"   = "endAt"   + INTERVAL '3 hours'
WHERE "createdAt" > '2026-05-06 16:41:39';

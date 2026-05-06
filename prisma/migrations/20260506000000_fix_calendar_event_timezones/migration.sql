-- Corrige os horários dos CalendarEvent gravados sem offset de fuso horário.
-- Antes da correção de timezone (commit c82b533), o formulário enviava a hora
-- sem indicador de fuso (ex: "16:30") e o Node.js (UTC) gravava 16:30 UTC
-- em vez de 16:30 BRT (= 19:30 UTC). O display agora usa BRT corretamente,
-- então os eventos existentes precisam ter +3h adicionadas uma única vez.
UPDATE "CalendarEvent"
SET "startAt" = "startAt" + INTERVAL '3 hours',
    "endAt"   = "endAt"   + INTERVAL '3 hours';

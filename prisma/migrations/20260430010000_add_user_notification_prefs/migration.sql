-- AlterTable
ALTER TABLE "User" ADD COLUMN     "notificationsEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "notificationLeadMinutes" INTEGER NOT NULL DEFAULT 15;

-- Índice único parcial para garantir idempotência de lembretes de agenda:
-- impede que o mesmo (userId, link) seja gravado duas vezes para type=AGENDA_REMINDER.
CREATE UNIQUE INDEX IF NOT EXISTS "Notification_agenda_reminder_unique"
  ON "Notification" ("userId", "link")
  WHERE "type" = 'AGENDA_REMINDER' AND "link" IS NOT NULL;

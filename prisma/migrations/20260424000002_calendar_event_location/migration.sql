-- AlterTable: add meetingLink and roomId to CalendarEvent
ALTER TABLE "CalendarEvent" ADD COLUMN "meetingLink" TEXT;
ALTER TABLE "CalendarEvent" ADD COLUMN "roomId" TEXT;

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_roomId_fkey"
  FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "CalendarEvent_roomId_idx" ON "CalendarEvent"("roomId");

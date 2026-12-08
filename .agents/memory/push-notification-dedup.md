---
name: Push notification deduplication
description: Como evitar notificações duplicadas (FCM + polling) e como edição de evento libera novo lembrete.
---

## Regra: tag do SW deve ser o ID da notificação

Dois caminhos exibem notificações push:
- **FCM → SW push event** (`sw.js`): usa `self.registration.showNotification()`
- **Polling → sw-register** (`sw-register.tsx`): usa `reg.showNotification()` via `showSwNotification()`

Se os dois usarem **tags diferentes**, o Chrome exibe **duas notificações**. Solução: ambos usam `tag: notificationId` (ID do banco). Chrome deduplica silenciosamente com `renotify: false`.

**Implementação:**
- `send-reminders/route.ts` passa `id: notification.id` no payload FCM
- `sw.js` usa `tag: payload.id || "agenda-reminder"` com `renotify: false`
- `sw-register.tsx` já usa `tag: n.id`

## Constraint parcial oculta no DB

Existe no banco um índice parcial **não mapeado no schema**:
```
Notification_agenda_reminder_unique: UNIQUE (userId, link) WHERE type='AGENDA_REMINDER' AND link IS NOT NULL
```
`prisma db push` não o remove (o schema diz "already in sync"). Ele causa `P2002 on (userId, link)` ao tentar criar segundo lembrete para o mesmo evento.

**Why:** Foi criado em sessão anterior com um schema diferente; o push posterior não o apagou.

**How to apply:** Ao editar um evento (`updateAgendaEvent` / `moveAgendaEvent`), sempre fazer `deleteMany({ type: "AGENDA_REMINDER", link: ... })` antes do update quando `startAt` ou `reminderMinutes` mudar. Isso limpa tanto o `dedupeKey` quanto a constraint parcial, permitindo que `send-reminders` crie uma nova notificação com o horário correto.

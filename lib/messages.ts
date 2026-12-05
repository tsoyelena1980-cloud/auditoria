import { and, eq } from "drizzle-orm";
import { GrammyError } from "grammy";
import { db, type Tx } from "@/db";
import { notificationTemplates, notifications, type NotificationType } from "@/db/schema";
import { sendText, type ReplyMarkup } from "./telegram-api";

const fallbackTemplates: Record<NotificationType, string> = {
  REMINDER_1D: `{name}, завтра первое занятие.

{course}
{date} в {time}
{address}
Преподаватель: {teacher}

Возьмите тетрадь. Вопросы: {admin_phone}`,
  CONFIRMATION: `{name}, запись подтверждена.

{course}
Старт: {date} в {time}
{address}
Преподаватель: {teacher}

Накануне пришлём напоминание. Вопросы: {admin_phone}`,
  CONFIRMATION_TOMORROW: `{name}, ждём вас {date} в {time}.

{course}
{address}
Преподаватель: {teacher}

Возьмите тетрадь. Вопросы: {admin_phone}`,
  RESCHEDULED: `{name}, занятие перенесено.

{course}
Новая дата: {date} в {time}
{address}
Преподаватель: {teacher}

Вопросы: {admin_phone}`,
  CANCELLED: `{name}, поток «{course}» отменён.

Можно выбрать другую группу на сайте: {link}
Если уже оплатили — позвоните: {admin_phone}`,
};

export function fillTemplate(body: string, vars: Record<string, string>) {
  return body.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? "");
}

export async function templateBody(type: NotificationType) {
  const [row] = await db
    .select()
    .from(notificationTemplates)
    .where(and(eq(notificationTemplates.type, type), eq(notificationTemplates.isActive, true)))
    .limit(1);
  return row?.bodyMd || fallbackTemplates[type];
}

export async function journalNotification(
  writer: Tx | typeof db,
  input: {
    enrollmentId: string;
    type: NotificationType;
    status: "pending" | "sent" | "failed" | "cancelled" | "skipped";
    sendAt?: Date;
    lastError?: string | null;
    messageId?: number | null;
  },
) {
  const now = new Date();
  await writer
    .insert(notifications)
    .values({
      enrollmentId: input.enrollmentId,
      type: input.type,
      sendAt: input.sendAt ?? now,
      status: input.status,
      attempts: input.status === "sent" || input.status === "failed" ? 1 : 0,
      lastError: input.lastError ?? null,
      sentAt: input.status === "sent" ? now : null,
      telegramMessageId: input.messageId ? String(input.messageId) : null,
    })
    .onConflictDoUpdate({
      target: [notifications.enrollmentId, notifications.type],
      set: {
        status: input.status,
        sendAt: input.sendAt ?? now,
        lastError: input.lastError ?? null,
        sentAt: input.status === "sent" ? now : null,
        telegramMessageId: input.messageId ? String(input.messageId) : null,
        attempts: input.status === "sent" ? 1 : undefined,
      },
    });
}

export function absentMarkup(enrollmentId: string): ReplyMarkup {
  return {
    inline_keyboard: [[{ text: "Не смогу прийти", callback_data: `absent:${enrollmentId}` }]],
  };
}

export async function deliverTemplate(input: {
  chatId: string;
  enrollmentId: string;
  type: NotificationType;
  vars: Record<string, string>;
  withAbsent?: boolean;
}) {
  const text = fillTemplate(await templateBody(input.type), input.vars);
  const markup = input.withAbsent ? absentMarkup(input.enrollmentId) : undefined;
  try {
    const sent = await sendText(input.chatId, text, markup);
    await journalNotification(db, {
      enrollmentId: input.enrollmentId,
      type: input.type,
      status: sent.ok ? "sent" : "failed",
      lastError: sent.ok ? null : sent.error,
      messageId: sent.messageId,
    });
    return sent;
  } catch (error) {
    const message = error instanceof GrammyError ? error.description : error instanceof Error ? error.message : "send failed";
    await journalNotification(db, {
      enrollmentId: input.enrollmentId,
      type: input.type,
      status: "failed",
      lastError: message,
    });
    return { ok: false as const, error: message, code: error instanceof GrammyError ? error.error_code : undefined };
  }
}

import { db } from "@/db";
import { writeAudit } from "./audit";
import { getSetting } from "./settings";
import { sendText, type ReplyMarkup } from "./telegram-api";

export async function notifyAdmin(text: string, url?: string, extra?: ReplyMarkup) {
  const chatId = await getSetting("admin_telegram_chat_id");
  const rows = [
    ...(extra?.inline_keyboard ?? []),
    ...(url ? [[{ text: "Открыть в админке", url }]] : []),
  ];
  const markup: ReplyMarkup | undefined = rows.length ? { inline_keyboard: rows } : undefined;
  if (!chatId) {
    await writeAudit(db, {
      entity: "telegram",
      action: "admin_notify_skipped",
      diff: { reason: "no_chat", text },
    });
    return { ok: false as const, error: "no_chat" };
  }
  const sent = await sendText(chatId, text, markup);
  if (!sent.ok) {
    await writeAudit(db, {
      entity: "telegram",
      action: "admin_notify_failed",
      diff: { error: sent.error, text },
    });
  }
  return sent;
}

export async function notifyStudentConfirmed(enrollmentId: string) {
  const { buildVars, loadEnrollmentContext } = await import("./enrollment-view");
  const context = await loadEnrollmentContext(enrollmentId);
  if (!context?.student.telegramChatId || !context.student.telegramActive) {
    return { ok: false as const, error: "no_chat" };
  }
  const vars = await buildVars(context);
  const text = [
    `${vars.name}, администратор подтвердил запись.`,
    "",
    vars.course,
    `Старт: ${vars.date} в ${vars.time}`,
    vars.address,
    `Преподаватель: ${vars.teacher}`,
    "",
    `Вопросы: ${vars.admin_phone}`,
  ].join("\n");
  return sendText(context.student.telegramChatId, text);
}

export async function notifyStudentDeclined(enrollmentId: string) {
  const { buildVars, loadEnrollmentContext } = await import("./enrollment-view");
  const context = await loadEnrollmentContext(enrollmentId);
  if (!context?.student.telegramChatId || !context.student.telegramActive) {
    return { ok: false as const, error: "no_chat" };
  }
  const vars = await buildVars(context);
  const text = [
    `${vars.name}, администратор отклонил запись.`,
    "",
    vars.course,
    `Старт был: ${vars.date} в ${vars.time}`,
    "",
    `Если это ошибка, позвоните: ${vars.admin_phone}`,
  ].join("\n");
  return sendText(context.student.telegramChatId, text);
}

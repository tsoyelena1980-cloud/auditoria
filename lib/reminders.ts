import { and, eq, inArray, sql } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { enrollments, notifications, students } from "@/db/schema";
import { confirmationKind, decideReminderUpdate } from "./decisions";
import { buildVars, loadEnrollmentContext } from "./enrollment-view";
import { formatDateTime } from "./format";
import { absentMarkup, deliverTemplate, fillTemplate, templateBody } from "./messages";
import { notifyAdmin } from "./notify";
import { getClock, getSetting } from "./settings";
import { computeReminderSendAt, startOfZonedDay } from "./time";
import { sendText } from "./telegram-api";

export async function scheduleReminder(tx: Tx | typeof db, enrollmentId: string, startAt: Date, clock: { hour: number; tz: string }) {
  const sendAt = computeReminderSendAt(startAt, clock.hour, clock.tz);
  const [existing] = await tx
    .select()
    .from(notifications)
    .where(and(eq(notifications.enrollmentId, enrollmentId), eq(notifications.type, "REMINDER_1D")))
    .limit(1);
  const decision = decideReminderUpdate(
    existing ? { status: existing.status, sendAt: existing.sendAt } : null,
    sendAt,
  );
  if (decision.action === "keep" || !decision.status) return;
  const lastError = decision.status === "skipped" ? "send_window_passed" : null;
  if (decision.action === "insert") {
    await tx.insert(notifications).values({
      enrollmentId,
      type: "REMINDER_1D",
      sendAt,
      status: decision.status,
      lastError,
    });
    return;
  }
  if (!existing) return;
  await tx
    .update(notifications)
    .set({
      sendAt,
      status: decision.status,
      attempts: 0,
      lastError,
      sentAt: null,
      telegramMessageId: null,
    })
    .where(eq(notifications.id, existing.id));
}

export async function cancelPendingReminder(tx: Tx | typeof db, enrollmentId: string) {
  await tx
    .update(notifications)
    .set({ status: "cancelled", lastError: "cancelled" })
    .where(
      and(
        eq(notifications.enrollmentId, enrollmentId),
        eq(notifications.type, "REMINDER_1D"),
        inArray(notifications.status, ["pending", "skipped"]),
      ),
    );
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type DueRow = {
  id: string;
  enrollment_id: string;
  attempts: number;
  enrollment_status: string;
  cohort_status: string;
  telegram_chat_id: string | null;
  telegram_active: boolean;
  student_id: string;
  start_at: Date | string;
};

export async function dispatchDueReminders() {
  const stats = { claimed: 0, sent: 0, failed: 0, skipped: 0, cancelled: 0 };
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(8412001)`);
    const result = await tx.execute(sql`
      SELECT n.id, n.enrollment_id, n.attempts,
             e.status AS enrollment_status,
             c.status AS cohort_status,
             s.telegram_chat_id, s.telegram_active, s.id AS student_id,
             c.start_at
      FROM notifications n
      JOIN enrollments e ON e.id = n.enrollment_id
      JOIN students s ON s.id = e.student_id
      JOIN cohorts c ON c.id = e.cohort_id
      WHERE n.status = 'pending'
        AND n.type = 'REMINDER_1D'
        AND n.send_at <= now() + interval '1 hour'
      FOR UPDATE OF n SKIP LOCKED
    `);
    const rows = rowsOf<DueRow>(result);
    stats.claimed = rows.length;
    for (const row of rows) {
      if (row.enrollment_status === "declined" || row.cohort_status === "cancelled" || row.cohort_status === "finished") {
        await tx.update(notifications).set({ status: "cancelled", lastError: "cancelled" }).where(eq(notifications.id, row.id));
        stats.cancelled += 1;
        continue;
      }
      if (!row.telegram_chat_id || !row.telegram_active) {
        await tx
          .update(notifications)
          .set({ status: "skipped", lastError: "no_chat_id" })
          .where(eq(notifications.id, row.id));
        stats.skipped += 1;
        continue;
      }
      const context = await loadEnrollmentContext(row.enrollment_id);
      if (!context) {
        await tx.update(notifications).set({ status: "failed", lastError: "missing_enrollment" }).where(eq(notifications.id, row.id));
        stats.failed += 1;
        continue;
      }
      const vars = await buildVars(context, "date");
      const text = fillTemplate(await templateBody("REMINDER_1D"), vars);
      let ok = false;
      let lastError = "no_token";
      let code: number | undefined;
      let messageId: number | undefined;
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        const sent = await sendText(row.telegram_chat_id, text, absentMarkup(row.enrollment_id));
        if (sent.ok) {
          ok = true;
          messageId = sent.messageId;
          break;
        }
        lastError = sent.error ?? "send failed";
        code = sent.code;
        if (code === 403 || lastError === "no_token") break;
        if (attempt < 3) await delay(350);
      }
      if (ok) {
        await tx
          .update(notifications)
          .set({
            status: "sent",
            sentAt: new Date(),
            lastError: null,
            telegramMessageId: messageId ? String(messageId) : null,
            attempts: (row.attempts ?? 0) + 1,
          })
          .where(eq(notifications.id, row.id));
        stats.sent += 1;
      } else {
        await tx
          .update(notifications)
          .set({ status: "failed", lastError, attempts: (row.attempts ?? 0) + 1 })
          .where(eq(notifications.id, row.id));
        stats.failed += 1;
        if (code === 403) {
          await tx.update(students).set({ telegramActive: false }).where(eq(students.id, row.student_id));
        }
      }
      await delay(40);
    }
  });
  await sendDailySummary(stats);
  return stats;
}

async function sendDailySummary(stats: { claimed: number; sent: number; failed: number; skipped: number }) {
  const chatId = await getSetting("admin_telegram_chat_id");
  const clock = await getClock();
  const from = startOfZonedDay(new Date(), clock.tz, 1);
  const to = startOfZonedDay(new Date(), clock.tz, 2);
  const result = await db.execute(sql`
    SELECT count(*)::int AS n
    FROM enrollments e
    JOIN students s ON s.id = e.student_id
    JOIN cohorts c ON c.id = e.cohort_id
    WHERE e.status IN ('new', 'confirmed', 'studying')
      AND (s.telegram_chat_id IS NULL OR s.telegram_active = false)
      AND c.start_at >= ${from}
      AND c.start_at < ${to}
      AND c.status IN ('open', 'closed', 'running')
  `);
  const missing = Number(rowsOf<{ n: number }>(result)[0]?.n ?? 0);
  const text = [
    "Сводка на сегодня",
    `Напоминаний в очереди: ${stats.claimed}`,
    `Отправлено: ${stats.sent}`,
    `Без Telegram в этой рассылке: ${stats.skipped}`,
    `Завтра стартуют и без Telegram (надо позвонить): ${missing}`,
    `Ошибок отправки: ${stats.failed}`,
  ].join("\n");
  if (!chatId) return { missing };
  const sent = await sendText(chatId, text);
  if (!sent.ok) {
    const { writeAudit } = await import("./audit");
    const { db: database } = await import("@/db");
    await writeAudit(database, { entity: "telegram", action: "admin_summary_failed", diff: { error: sent.error } });
  }
  return { missing };
}

export async function deliverConfirmation(enrollmentId: string) {
  const context = await loadEnrollmentContext(enrollmentId);
  if (!context?.student.telegramChatId || !context.student.telegramActive) return { ok: false as const, error: "no_chat" };
  const [reminder] = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.enrollmentId, enrollmentId), eq(notifications.type, "REMINDER_1D")))
    .limit(1);
  const kind = confirmationKind(
    context.cohort.startAt,
    reminder ? { status: reminder.status, sendAt: reminder.sendAt } : null,
  );
  const sent = await deliverTemplate({
    chatId: context.student.telegramChatId,
    enrollmentId,
    type: kind,
    vars: await buildVars(context, kind === "CONFIRMATION_TOMORROW" ? "relative" : "date"),
    withAbsent: true,
  });
  if (sent.ok && kind === "CONFIRMATION_TOMORROW") {
    await db
      .update(notifications)
      .set({ status: "sent", sentAt: new Date(), lastError: "combined_with_confirmation" })
      .where(
        and(
          eq(notifications.enrollmentId, enrollmentId),
          eq(notifications.type, "REMINDER_1D"),
          inArray(notifications.status, ["pending", "skipped"]),
        ),
      );
  }
  return sent;
}

export async function notifyRescheduled(enrollmentIds: string[]) {
  for (const enrollmentId of enrollmentIds) {
    const context = await loadEnrollmentContext(enrollmentId);
    if (!context?.student.telegramChatId || !context.student.telegramActive) continue;
    await deliverTemplate({
      chatId: context.student.telegramChatId,
      enrollmentId,
      type: "RESCHEDULED",
      vars: await buildVars(context),
      withAbsent: true,
    });
  }
}

export async function notifyCancelled(enrollmentIds: string[]) {
  for (const enrollmentId of enrollmentIds) {
    const context = await loadEnrollmentContext(enrollmentId);
    if (!context?.student.telegramChatId || !context.student.telegramActive) continue;
    await deliverTemplate({
      chatId: context.student.telegramChatId,
      enrollmentId,
      type: "CANCELLED",
      vars: await buildVars(context),
    });
  }
}

export async function markAbsent(enrollmentId: string, chatId: string) {
  const context = await loadEnrollmentContext(enrollmentId);
  if (!context || context.student.telegramChatId !== chatId) return { ok: false as const };
  await db
    .update(enrollments)
    .set({ status: "needs_contact", updatedAt: new Date() })
    .where(eq(enrollments.id, enrollmentId));
  const clock = await getClock();
  await notifyAdmin(
    `Не смогу прийти\n${context.student.fullName}\n${context.student.phone}\n${context.courseTitle}, ${formatDateTime(context.cohort.startAt, clock.tz)}`,
    `${process.env.APP_URL}/admin/enrollments/${enrollmentId}`,
  );
  return { ok: true as const };
}

function rowsOf<T>(result: unknown): T[] {
  if (result && typeof result === "object" && "rows" in result && Array.isArray((result as { rows: T[] }).rows)) {
    return (result as { rows: T[] }).rows;
  }
  return Array.isArray(result) ? (result as T[]) : [];
}

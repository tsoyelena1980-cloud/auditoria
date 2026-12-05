import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { ACTIVE_ENROLLMENT_STATUSES, cohorts, courses, enrollments, students } from "@/db/schema";
import { formatDateTime } from "./format";
import { deliverConfirmation } from "./reminders";
import { getClock, setSetting, getSetting } from "./settings";

export async function linkStudentToken(token: string, chatId: number, username?: string) {
  if (token.startsWith("admin_")) {
    const expected = await getSetting("admin_bind_token");
    if (!expected || expected !== token.slice("admin_".length)) return { kind: "invalid" as const };
    await setSetting("admin_telegram_chat_id", String(chatId));
    await setSetting("admin_bind_token", "");
    return { kind: "admin" as const };
  }

  const [enrollment] = await db.select().from(enrollments).where(eq(enrollments.tgLinkToken, token)).limit(1);
  if (!enrollment) return { kind: "invalid" as const };
  const issued = enrollment.updatedAt ?? enrollment.createdAt;
  if (!enrollment.tgLinkedAt && Date.now() - issued.getTime() > 7 * 24 * 60 * 60 * 1000) {
    return { kind: "expired" as const };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(students)
      .set({
        telegramChatId: String(chatId),
        telegramUsername: username ?? null,
        telegramActive: true,
      })
      .where(eq(students.id, enrollment.studentId));
    if (!enrollment.tgLinkedAt) {
      await tx.update(enrollments).set({ tgLinkedAt: new Date(), updatedAt: new Date() }).where(eq(enrollments.id, enrollment.id));
    }
  });

  const sent = await deliverConfirmation(enrollment.id);
  return { kind: "student" as const, enrollmentId: enrollment.id, delivered: Boolean(sent && "ok" in sent && sent.ok) };
}

export async function listByChat(chatId: number) {
  const clock = await getClock();
  const rows = await db
    .select({
      course: courses.title,
      startAt: cohorts.startAt,
      status: enrollments.status,
    })
    .from(enrollments)
    .innerJoin(students, eq(enrollments.studentId, students.id))
    .innerJoin(cohorts, eq(enrollments.cohortId, cohorts.id))
    .innerJoin(courses, eq(cohorts.courseId, courses.id))
    .where(and(eq(students.telegramChatId, String(chatId)), inArray(enrollments.status, [...ACTIVE_ENROLLMENT_STATUSES])));
  return rows.map((row) => `${row.course} — ${formatDateTime(row.startAt, clock.tz)}`);
}

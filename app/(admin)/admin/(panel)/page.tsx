import { and, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { ACTIVE_ENROLLMENT_STATUSES, auditLog, cohorts, courses, enrollments, notifications, payments, students } from "@/db/schema";
import { formatDateTime, seatsLabel } from "@/lib/format";
import { getClock } from "@/lib/settings";
import { startOfZonedDay, getZonedParts, zonedToUtc } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const error = (await searchParams).error;
  const clock = await getClock();
  const now = new Date();
  const parts = getZonedParts(now, clock.tz);
  const monthStart = zonedToUtc(parts.year, parts.month, 1, 0, 0, clock.tz);
  const upcoming = await db
    .select()
    .from(cohorts)
    .innerJoin(courses, eq(courses.id, cohorts.courseId))
    .where(and(gte(cohorts.startAt, now), inArray(cohorts.status, ["open", "running"])))
    .orderBy(cohorts.startAt)
    .limit(8);
  const ids = upcoming.map((row) => row.cohorts.id);
  const takenRows = ids.length
    ? await db
        .select({ id: enrollments.cohortId, n: sql<number>`count(*)::int` })
        .from(enrollments)
        .where(and(inArray(enrollments.cohortId, ids), inArray(enrollments.status, [...ACTIVE_ENROLLMENT_STATUSES])))
        .groupBy(enrollments.cohortId)
    : [];
  const taken = new Map(takenRows.map((row) => [row.id, Number(row.n)]));
  const [n7] = await db.select({ n: count() }).from(enrollments).where(gte(enrollments.createdAt, new Date(now.getTime() - 7 * 86400000)));
  const [n30] = await db.select({ n: count() }).from(enrollments).where(gte(enrollments.createdAt, new Date(now.getTime() - 30 * 86400000)));
  const [paid] = await db
    .select({ n: sql<number>`coalesce(sum(${payments.amount}), 0)::int` })
    .from(payments)
    .where(and(eq(payments.status, "paid"), gte(payments.paidAt, monthStart)));
  const [noTg] = await db
    .select({ n: count() })
    .from(enrollments)
    .innerJoin(students, eq(students.id, enrollments.studentId))
    .innerJoin(cohorts, eq(cohorts.id, enrollments.cohortId))
    .where(and(inArray(enrollments.status, [...ACTIVE_ENROLLMENT_STATUSES]), sql`${students.telegramChatId} is null`, gte(cohorts.startAt, now)));
  const [failed] = await db.select({ n: count() }).from(notifications).where(eq(notifications.status, "failed"));
  const [adminFailed] = await db.select({ n: count() }).from(auditLog).where(eq(auditLog.action, "admin_notify_failed"));

  return (
    <>
      <h1>Сводка</h1>
      {error ? <p className="flash error">{error}</p> : null}
      <div className="facts">
        <div><b>{n7?.n ?? 0}</b> заявок за 7 дней</div>
        <div><b>{n30?.n ?? 0}</b> заявок за 30 дней</div>
        <div><b>{Number(paid?.n ?? 0).toLocaleString("ru-RU")}</b> сум оплат за месяц</div>
        <div><b>{noTg?.n ?? 0}</b> без Telegram</div>
      </div>
      <p>Неудачных отправок: {failed?.n ?? 0}. Не дошло администратору: {adminFailed?.n ?? 0}.</p>
      <h2>Ближайшие старты</h2>
      <table className="sheet">
        <thead><tr><th>Курс</th><th>Старт</th><th>Места</th><th>Оплата потока</th></tr></thead>
        <tbody>
          {upcoming.map((row) => {
            const left = row.cohorts.capacity - (taken.get(row.cohorts.id) ?? 0);
            return (
              <tr key={row.cohorts.id}>
                <td>{row.courses.title}</td>
                <td>{formatDateTime(row.cohorts.startAt, clock.tz)}</td>
                <td>{seatsLabel(left)}</td>
                <td>{row.cohorts.status}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

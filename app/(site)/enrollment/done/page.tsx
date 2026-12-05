import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { cohorts, courses, enrollments } from "@/db/schema";
import { formatDateTime, formatMoney, placeLine, ticketNo } from "@/lib/format";
import { telegramDeepLink } from "@/lib/telegram-api";
import { getClock } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Талон записи", referrer: "no-referrer" };

export default async function DonePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const token = (await searchParams).t;
  if (!token) notFound();
  const [row] = await db
    .select({ enrollment: enrollments, cohort: cohorts, course: courses.title })
    .from(enrollments)
    .innerJoin(cohorts, eq(enrollments.cohortId, cohorts.id))
    .innerJoin(courses, eq(cohorts.courseId, courses.id))
    .where(eq(enrollments.tgLinkToken, token))
    .limit(1);
  if (!row) notFound();
  const clock = await getClock();
  const link = telegramDeepLink(token);
  return (
    <section className="wrap section">
      <article className="ticket">
        <header>
          <span>Талон</span>
          <strong className="mono">{ticketNo(row.enrollment.id)}</strong>
        </header>
        <dl>
          <dt>Курс</dt><dd>{row.course}</dd>
          <dt>Старт</dt><dd>{formatDateTime(row.cohort.startAt, clock.tz)}</dd>
          <dt>Место</dt><dd>{placeLine(row.cohort)}</dd>
          <dt>К оплате</dt><dd>{formatMoney(row.enrollment.priceDue)}</dd>
        </dl>
      </article>
      {link ? <p><a className="btn" href={link}>Получить напоминание в Telegram</a></p> : <p>Заявка сохранена. Напоминание подключим, когда будет настроен бот.</p>}
    </section>
  );
}

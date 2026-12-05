import { and, asc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { cohorts, courses } from "@/db/schema";
import { currentPrice } from "./decisions";
import { formatDate, formatMoney, formatTime, languageLabel } from "./format";
import { getClock, getContacts } from "./settings";

export async function coursesText() {
  const rows = await db.select().from(courses).where(eq(courses.isPublished, true)).orderBy(asc(courses.sortOrder));
  if (!rows.length) return "Сейчас нет опубликованных курсов.";
  const site = process.env.APP_URL || "http://localhost:3000";
  return rows.map((course) => `${course.title}\n${course.outcome}\n${site}/courses/${course.slug}`).join("\n\n");
}

export async function scheduleText() {
  const clock = await getClock();
  const rows = await db
    .select({ cohort: cohorts, title: courses.title })
    .from(cohorts)
    .innerJoin(courses, eq(courses.id, cohorts.courseId))
    .where(and(eq(cohorts.status, "open"), gte(cohorts.startAt, new Date())))
    .orderBy(asc(cohorts.startAt))
    .limit(6);
  if (!rows.length) return "Открытых групп сейчас нет. Оставьте заявку на сайте, и мы напишем о следующем наборе.";
  return rows
    .map((row) => {
      const when = `${formatDate(row.cohort.startAt, clock.tz)}, ${formatTime(row.cohort.startAt, clock.tz)}`;
      return `${row.title}\n${when}, ${languageLabel[row.cohort.language]}\n${formatMoney(currentPrice(row.cohort))}`;
    })
    .join("\n\n");
}

export async function openCohorts() {
  const clock = await getClock();
  const rows = await db
    .select({ cohort: cohorts, title: courses.title })
    .from(cohorts)
    .innerJoin(courses, eq(courses.id, cohorts.courseId))
    .where(and(eq(cohorts.status, "open"), gte(cohorts.startAt, new Date())))
    .orderBy(asc(cohorts.startAt))
    .limit(8);
  return rows.map((row) => ({
    id: row.cohort.id,
    label: `${row.title}, ${formatDate(row.cohort.startAt, clock.tz)}, ${formatTime(row.cohort.startAt, clock.tz)}`.slice(0, 60),
  }));
}

export async function contactsText() {
  const contacts = await getContacts();
  return `${contacts.legalName}\n${contacts.address}\n${contacts.hours}\n${contacts.phoneDisplay}`;
}

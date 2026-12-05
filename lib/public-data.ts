import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { db } from "@/db";
import { ACTIVE_ENROLLMENT_STATUSES, cohorts, courses, enrollments, teachers, type CourseLanguage } from "@/db/schema";
import { currentPrice } from "./decisions";
import { getAssistantRules, getContacts } from "./settings";

export type PublicCohort = {
  id: string;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  outcome: string;
  colorCode: string;
  title: string;
  startAt: string;
  language: CourseLanguage;
  format: "offline" | "online" | "hybrid";
  scheduleText: string;
  durationWeeks: number | null;
  lessonsCount: number | null;
  lessonDurationMin: number | null;
  address: string | null;
  room: string | null;
  onlineUrl: string | null;
  price: number;
  earlyPrice: number | null;
  earlyPriceUntil: string | null;
  currentPrice: number;
  capacity: number;
  seatsLeft: number;
  teacherName: string | null;
};

export type PublicCourse = {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  descriptionMd: string;
  programMd: string;
  audience: string;
  outcome: string;
  coverImage: string | null;
  colorCode: string;
  sortOrder: number;
};

export type PublicTeacher = {
  id: string;
  fullName: string;
  photo: string | null;
  bio: string;
  courses: { title: string; colorCode: string }[];
};

async function seatMap(ids: string[]) {
  const map = new Map<string, number>();
  if (!ids.length) return map;
  const rows = await db
    .select({
      cohortId: enrollments.cohortId,
      n: sql<number>`count(*)::int`,
    })
    .from(enrollments)
    .where(and(inArray(enrollments.cohortId, ids), inArray(enrollments.status, [...ACTIVE_ENROLLMENT_STATUSES])))
    .groupBy(enrollments.cohortId);
  for (const row of rows) map.set(row.cohortId, Number(row.n));
  return map;
}

async function loadCohorts(courseSlug: string, lang: string): Promise<PublicCohort[]> {
  const filters = [eq(cohorts.status, "open"), eq(courses.isPublished, true)];
  if (courseSlug) filters.push(eq(courses.slug, courseSlug));
  if (lang === "ru" || lang === "uz" || lang === "en") filters.push(eq(cohorts.language, lang));
  const rows = await db
    .select({
      cohort: cohorts,
      slug: courses.slug,
      courseTitle: courses.title,
      outcome: courses.outcome,
      colorCode: courses.colorCode,
      teacherName: teachers.fullName,
    })
    .from(cohorts)
    .innerJoin(courses, eq(cohorts.courseId, courses.id))
    .leftJoin(teachers, eq(cohorts.teacherId, teachers.id))
    .where(and(...filters))
    .orderBy(asc(cohorts.startAt));
  const taken = await seatMap(rows.map((row) => row.cohort.id));
  return rows.map((row) => {
    const seatsLeft = Math.max(0, row.cohort.capacity - (taken.get(row.cohort.id) ?? 0));
    return {
      id: row.cohort.id,
      courseId: row.cohort.courseId,
      courseSlug: row.slug,
      courseTitle: row.courseTitle,
      outcome: row.outcome,
      colorCode: row.colorCode,
      title: row.cohort.title,
      startAt: row.cohort.startAt.toISOString(),
      language: row.cohort.language,
      format: row.cohort.format,
      scheduleText: row.cohort.scheduleText,
      durationWeeks: row.cohort.durationWeeks,
      lessonsCount: row.cohort.lessonsCount,
      lessonDurationMin: row.cohort.lessonDurationMin,
      address: row.cohort.address,
      room: row.cohort.room,
      onlineUrl: row.cohort.onlineUrl,
      price: row.cohort.price,
      earlyPrice: row.cohort.earlyPrice,
      earlyPriceUntil: row.cohort.earlyPriceUntil?.toISOString() ?? null,
      currentPrice: currentPrice(row.cohort),
      capacity: row.cohort.capacity,
      seatsLeft,
      teacherName: row.teacherName,
    };
  });
}

async function loadCourses(): Promise<PublicCourse[]> {
  const rows = await db.select().from(courses).where(eq(courses.isPublished, true)).orderBy(asc(courses.sortOrder));
  return rows.map((course) => ({
    id: course.id,
    slug: course.slug,
    title: course.title,
    shortDescription: course.shortDescription,
    descriptionMd: course.descriptionMd,
    programMd: course.programMd,
    audience: course.audience,
    outcome: course.outcome,
    coverImage: course.coverImage,
    colorCode: course.colorCode,
    sortOrder: course.sortOrder,
  }));
}

async function loadTeachers(): Promise<PublicTeacher[]> {
  const rows = await db
    .select({
      teacher: teachers,
      courseTitle: courses.title,
      colorCode: courses.colorCode,
    })
    .from(teachers)
    .leftJoin(cohorts, eq(cohorts.teacherId, teachers.id))
    .leftJoin(courses, eq(courses.id, cohorts.courseId))
    .orderBy(asc(teachers.fullName));
  const grouped = new Map<string, PublicTeacher>();
  for (const row of rows) {
    const current = grouped.get(row.teacher.id) ?? {
      id: row.teacher.id,
      fullName: row.teacher.fullName,
      photo: row.teacher.photo,
      bio: row.teacher.bio,
      courses: [],
    };
    if (row.courseTitle && row.colorCode && !current.courses.some((course) => course.title === row.courseTitle)) {
      current.courses.push({ title: row.courseTitle, colorCode: row.colorCode });
    }
    grouped.set(row.teacher.id, current);
  }
  return [...grouped.values()];
}

export const getOpenCohorts = unstable_cache(loadCohorts, ["open-cohorts"], { revalidate: 60, tags: ["public"] });
export const getPublishedCourses = unstable_cache(loadCourses, ["published-courses"], { revalidate: 60, tags: ["public"] });
export const getPublicTeachers = unstable_cache(loadTeachers, ["public-teachers", "bios-2"], { revalidate: 60, tags: ["public"] });

export async function getShell() {
  const [courseRows, cohortRows, contacts, rules] = await Promise.all([
    getPublishedCourses(),
    getOpenCohorts("", ""),
    getContacts(),
    getAssistantRules(),
  ]);
  return {
    contacts,
    rules,
    timeZone: process.env.APP_TIMEZONE || "Asia/Tashkent",
    courses: courseRows.map((course) => ({
      id: course.id,
      slug: course.slug,
      title: course.title,
      outcome: course.outcome,
      colorCode: course.colorCode,
      audience: course.audience,
      shortDescription: course.shortDescription,
    })),
    cohorts: cohortRows,
  };
}

export async function getCoursePage(slug: string) {
  const [course] = (await getPublishedCourses()).filter((item) => item.slug === slug);
  if (!course) return null;
  const cohorts = await getOpenCohorts(slug, "");
  const teachers = (await getPublicTeachers()).filter((teacher) => teacher.courses.some((item) => item.title === course.title));
  return { course, cohorts, teachers };
}

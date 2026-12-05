import { eq } from "drizzle-orm";
import { db } from "@/db";
import { cohorts, courses, enrollments, students, teachers } from "@/db/schema";
import { formatDate, formatRelativeDate, formatTime, placeLine } from "./format";
import { getClock, getContacts } from "./settings";

export async function loadEnrollmentContext(enrollmentId: string) {
  const [row] = await db
    .select({
      enrollment: enrollments,
      student: students,
      cohort: cohorts,
      courseTitle: courses.title,
      courseSlug: courses.slug,
      teacherName: teachers.fullName,
    })
    .from(enrollments)
    .innerJoin(students, eq(enrollments.studentId, students.id))
    .innerJoin(cohorts, eq(enrollments.cohortId, cohorts.id))
    .innerJoin(courses, eq(cohorts.courseId, courses.id))
    .leftJoin(teachers, eq(cohorts.teacherId, teachers.id))
    .where(eq(enrollments.id, enrollmentId))
    .limit(1);
  return row ?? null;
}

export async function buildVars(
  row: NonNullable<Awaited<ReturnType<typeof loadEnrollmentContext>>>,
  dateMode: "date" | "relative" = "date",
) {
  const clock = await getClock();
  const contacts = await getContacts();
  const date =
    dateMode === "relative"
      ? formatRelativeDate(row.cohort.startAt, new Date(), clock.tz)
      : formatDate(row.cohort.startAt, clock.tz);
  return {
    name: row.student.fullName,
    course: row.courseTitle,
    date,
    time: formatTime(row.cohort.startAt, clock.tz),
    address: placeLine(row.cohort),
    link: row.cohort.onlineUrl || process.env.APP_URL || "",
    teacher: row.teacherName || "преподаватель центра",
    admin_phone: contacts.phoneDisplay,
  };
}

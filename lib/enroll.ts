import { randomBytes } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "@/db";
import {
  ACTIVE_ENROLLMENT_STATUSES,
  cohorts,
  courses,
  enrollments,
  students,
  waitlist,
  type EnrollmentSource,
} from "@/db/schema";
import { currentPrice } from "./decisions";
import { formatDateTime, sourceLabel } from "./format";
import { normalizePhone } from "./phone";
import { notifyAdmin } from "./notify";
import { deliverConfirmation, scheduleReminder } from "./reminders";
import { getClock } from "./settings";

export class EnrollError extends Error {
  constructor(
    message: string,
    readonly code: "validation" | "closed" | "full" | "conflict",
  ) {
    super(message);
  }
}

export type EnrollmentInput = {
  cohortId: string;
  fullName: string;
  phone: string;
  comment?: string;
  consent: boolean;
  source: EnrollmentSource;
  telegram?: { chatId: string; username?: string };
  holdConfirmation?: boolean;
};

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  if ("code" in error && (error as { code?: string }).code === "23505") return true;
  if ("cause" in error) return isUniqueViolation((error as { cause?: unknown }).cause);
  return false;
}

export function refreshPublic() {
  try {
    revalidateTag("public", "max");
    revalidatePath("/");
    revalidatePath("/schedule");
    revalidatePath("/prices");
    revalidatePath("/teachers");
    revalidatePath("/courses", "layout");
  } catch {
    // scripts and unit tests have no Next cache
  }
}

export async function createEnrollment(input: EnrollmentInput) {
  try {
    return await createEnrollmentOnce(input);
  } catch (error) {
    if (isUniqueViolation(error)) return createEnrollmentOnce(input);
    throw error;
  }
}

async function createEnrollmentOnce(input: EnrollmentInput) {
  if (!input.consent) throw new EnrollError("Нужно согласие на обработку данных", "validation");
  const phone = normalizePhone(input.phone);
  if (!phone) {
    throw new EnrollError("Проверьте номер: нужно 9 цифр после +998 или полный номер с кодом страны", "validation");
  }
  const fullName = input.fullName.trim();
  const clock = await getClock();
  const token = randomBytes(16).toString("hex");

  const created = await db.transaction(async (tx) => {
    const [cohort] = await tx.select().from(cohorts).where(eq(cohorts.id, input.cohortId)).for("update").limit(1);
    if (!cohort || cohort.status !== "open") throw new EnrollError("Набор в эту группу закрыт", "closed");

    const [{ n: taken }] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(enrollments)
      .where(and(eq(enrollments.cohortId, cohort.id), inArray(enrollments.status, [...ACTIVE_ENROLLMENT_STATUSES])));

    let [student] = await tx.select().from(students).where(eq(students.phone, phone)).limit(1);
    if (student) {
      [student] = await tx.select().from(students).where(eq(students.id, student.id)).for("update").limit(1);
    }

    const [existing] = student
      ? await tx
          .select()
          .from(enrollments)
          .where(and(eq(enrollments.studentId, student.id), eq(enrollments.cohortId, cohort.id)))
          .limit(1)
      : [];

    if (student && input.telegram) {
      await tx
        .update(students)
        .set({
          telegramChatId: input.telegram.chatId,
          telegramUsername: input.telegram.username ?? student.telegramUsername,
          telegramActive: true,
        })
        .where(eq(students.id, student.id));
      student = {
        ...student,
        telegramChatId: input.telegram.chatId,
        telegramUsername: input.telegram.username ?? student.telegramUsername,
        telegramActive: true,
      };
    }

    if (existing && existing.status !== "declined") {
      return { enrollment: existing, student: student!, cohort, already: true as const };
    }
    if (Number(taken) >= cohort.capacity) throw new EnrollError("Мест нет. Можно встать в лист ожидания.", "full");

    if (!student) {
      [student] = await tx
        .insert(students)
        .values({
          fullName,
          phone,
          consentAt: new Date(),
          telegramChatId: input.telegram?.chatId,
          telegramUsername: input.telegram?.username ?? null,
          telegramActive: Boolean(input.telegram),
        })
        .returning();
    } else {
      await tx.update(students).set({ fullName, consentAt: student.consentAt ?? new Date() }).where(eq(students.id, student.id));
      student = { ...student, fullName };
    }

    const priceDue = currentPrice(cohort);
    const note = input.comment?.trim() ? `Комментарий: ${input.comment.trim()}` : null;
    const enrollment = existing
      ? (
          await tx
            .update(enrollments)
            .set({
              status: "new",
              source: input.source,
              priceDue,
              tgLinkToken: token,
              tgLinkedAt: input.telegram ? new Date() : null,
              adminNote: note ?? existing.adminNote,
              updatedAt: new Date(),
            })
            .where(eq(enrollments.id, existing.id))
            .returning()
        )[0]
      : (
          await tx
            .insert(enrollments)
            .values({
              studentId: student.id,
              cohortId: cohort.id,
              status: "new",
              source: input.source,
              priceDue,
              tgLinkToken: token,
              tgLinkedAt: input.telegram ? new Date() : null,
              adminNote: note,
            })
            .returning()
        )[0];

    await scheduleReminder(tx, enrollment.id, cohort.startAt, clock);
    return { enrollment, student, cohort, already: false as const };
  });

  const [course] = await db.select({ title: courses.title }).from(courses).where(eq(courses.id, created.cohort.courseId)).limit(1);
  const when = formatDateTime(created.cohort.startAt, clock.tz);
  if (!created.already) {
    if (!input.holdConfirmation && created.student.telegramChatId && created.student.telegramActive) {
      await deliverConfirmation(created.enrollment.id);
    }
    refreshPublic();
  }
  if (!created.already || input.telegram) {
    const title = created.already ? "Повторная заявка" : "Новая заявка";
    await notifyAdmin(
      `${title}\n${created.student.fullName}\n${created.student.phone}\n${course?.title ?? "Курс"} · ${when}\nИсточник: ${sourceLabel[created.enrollment.source]}`,
      `${process.env.APP_URL}/admin/enrollments/${created.enrollment.id}`,
      {
        inline_keyboard: [[
          { text: "Подтвердить", callback_data: `confirm:${created.enrollment.id}` },
          { text: "Отклонить", callback_data: `decline:${created.enrollment.id}` },
        ]],
      },
    );
  }

  return created;
}

export async function joinWaitlist(input: {
  courseId: string;
  language: "ru" | "uz" | "en";
  fullName: string;
  phone: string;
  consent: boolean;
}) {
  if (!input.consent) throw new EnrollError("Нужно согласие на обработку данных", "validation");
  const phone = normalizePhone(input.phone);
  if (!phone) throw new EnrollError("Проверьте номер: нужно 9 цифр после +998 или полный номер с кодом страны", "validation");
  const [course] = await db.select().from(courses).where(eq(courses.id, input.courseId)).limit(1);
  if (!course || !course.isPublished) throw new EnrollError("Направление не найдено", "closed");

  const [existing] = await db
    .select()
    .from(waitlist)
    .where(and(eq(waitlist.courseId, course.id), eq(waitlist.phone, phone), eq(waitlist.language, input.language)))
    .limit(1);
  if (existing && !existing.notifiedAt) return { row: existing, already: true as const };

  const [row] = await db
    .insert(waitlist)
    .values({
      courseId: course.id,
      language: input.language,
      fullName: input.fullName.trim(),
      phone,
    })
    .returning();

  const { languageLabel } = await import("./format");
  await notifyAdmin(
    `Лист ожидания\n${row.fullName}\n${row.phone}\n${course.title}, язык: ${languageLabel[row.language]}`,
    `${process.env.APP_URL}/admin/waitlist`,
  );
  return { row, already: false as const };
}

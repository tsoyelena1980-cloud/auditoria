"use server";

import { randomBytes } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { getServerSession } from "next-auth";
import { encode } from "next-auth/jwt";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import {
  ACTIVE_ENROLLMENT_STATUSES,
  adminUsers,
  cohorts,
  courses,
  enrollments,
  notificationTemplates,
  notifications,
  payments,
  students,
  teachers,
  waitlist,
  type CohortFormat,
  type CohortStatus,
  type CourseLanguage,
  type EnrollmentStatus,
  type PaymentMethod,
} from "@/db/schema";
import { ADMIN_EMAIL } from "@/lib/admin-email";
import { writeAudit } from "@/lib/audit";
import { authOptions } from "@/lib/auth";
import { refreshPublic, createEnrollment } from "@/lib/enroll";
import { requireAdmin, requireUser } from "@/lib/guard";
import { normalizePhone } from "@/lib/phone";
import { cancelPendingReminder, dispatchDueReminders, notifyCancelled, notifyRescheduled, scheduleReminder } from "@/lib/reminders";
import { getClock, setSetting } from "@/lib/settings";
import { fromDatetimeLocalValue } from "@/lib/time";

function isRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error && String((error as { digest?: string }).digest).includes("NEXT_REDIRECT");
}

function bounce(path: string, error: string): never {
  redirect(`${path}?error=${encodeURIComponent(error)}`);
}

function text(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function integer(form: FormData, key: string) {
  const raw = text(form, key);
  if (!raw) return null;
  const value = Number(raw);
  if (!Number.isFinite(value)) bounce("/admin", `Поле ${key} должно быть числом`);
  return Math.round(value);
}

export async function saveCourse(form: FormData) {
  const user = await requireUser();
  const id = text(form, "id");
  const title = text(form, "title");
  const slug = text(form, "slug");
  if (title.length < 2 || !/^[a-z0-9-]+$/.test(slug)) bounce(id ? `/admin/courses/${id}` : "/admin/courses/new", "Укажите название и slug латиницей");
  const values = {
    title,
    slug,
    shortDescription: text(form, "shortDescription"),
    descriptionMd: text(form, "descriptionMd"),
    programMd: text(form, "programMd"),
    audience: text(form, "audience"),
    outcome: text(form, "outcome"),
    coverImage: text(form, "coverImage") || null,
    colorCode: text(form, "colorCode") || "#1F3A5F",
    sortOrder: integer(form, "sortOrder") ?? 0,
    isPublished: form.get("isPublished") === "on",
    updatedAt: new Date(),
  };
  const saved = id
    ? (await db.update(courses).set(values).where(eq(courses.id, id)).returning())[0]
    : (await db.insert(courses).values(values).returning())[0];
  await writeAudit(db, { adminUserId: user.id, entity: "course", entityId: saved.id, action: id ? "update" : "create", diff: values });
  refreshPublic();
  revalidatePath("/admin/courses");
  redirect("/admin/courses?saved=1");
}

export async function deleteCourse(form: FormData) {
  const user = await requireAdmin();
  const id = text(form, "id");
  await db.delete(courses).where(eq(courses.id, id));
  await writeAudit(db, { adminUserId: user.id, entity: "course", entityId: id, action: "delete" });
  refreshPublic();
  redirect("/admin/courses?saved=1");
}

export async function saveTeacher(form: FormData) {
  const user = await requireUser();
  const id = text(form, "id");
  const fullName = text(form, "fullName");
  if (fullName.length < 2) bounce("/admin/teachers/new", "Укажите имя");
  const values = { fullName, bio: text(form, "bio"), photo: text(form, "photo") || null };
  const saved = id
    ? (await db.update(teachers).set(values).where(eq(teachers.id, id)).returning())[0]
    : (await db.insert(teachers).values(values).returning())[0];
  await writeAudit(db, { adminUserId: user.id, entity: "teacher", entityId: saved.id, action: id ? "update" : "create" });
  refreshPublic();
  redirect("/admin/teachers?saved=1");
}

export async function deleteTeacher(form: FormData) {
  const user = await requireAdmin();
  const id = text(form, "id");
  await db.delete(teachers).where(eq(teachers.id, id));
  await writeAudit(db, { adminUserId: user.id, entity: "teacher", entityId: id, action: "delete" });
  refreshPublic();
  redirect("/admin/teachers?saved=1");
}

export async function saveCohort(form: FormData) {
  const user = await requireUser();
  const id = text(form, "id");
  const back = id ? `/admin/cohorts/${id}` : "/admin/cohorts/new";
  const clock = await getClock();
  let startAt: Date;
  try {
    startAt = fromDatetimeLocalValue(text(form, "startAt"), clock.tz);
  } catch {
    bounce(back, "Укажите дату и время старта");
  }
  const price = integer(form, "price");
  const capacity = integer(form, "capacity");
  if (!price || !capacity) bounce(back, "Укажите цену и число мест");
  const earlyRaw = text(form, "earlyPriceUntil");
  const values = {
    courseId: text(form, "courseId"),
    teacherId: text(form, "teacherId") || null,
    title: text(form, "title") || "Поток",
    startAt: startAt!,
    durationWeeks: integer(form, "durationWeeks"),
    lessonsCount: integer(form, "lessonsCount"),
    lessonDurationMin: integer(form, "lessonDurationMin"),
    scheduleText: text(form, "scheduleText"),
    language: (text(form, "language") || "ru") as CourseLanguage,
    format: (text(form, "format") || "offline") as CohortFormat,
    address: text(form, "address") || null,
    room: text(form, "room") || null,
    onlineUrl: text(form, "onlineUrl") || null,
    capacity: capacity!,
    price: price!,
    earlyPrice: integer(form, "earlyPrice"),
    earlyPriceUntil: earlyRaw ? fromDatetimeLocalValue(earlyRaw, clock.tz) : null,
    status: (text(form, "status") || "draft") as CohortStatus,
    updatedAt: new Date(),
  };
  if (!values.courseId) bounce(back, "Выберите направление");

  let reschedule: string[] = [];
  let cancelled: string[] = [];
  const savedId = await db.transaction(async (tx) => {
    if (!id) {
      const [created] = await tx.insert(cohorts).values(values).returning();
      await writeAudit(tx, { adminUserId: user.id, entity: "cohort", entityId: created.id, action: "create", diff: { status: values.status } });
      return created.id;
    }
    const [prev] = await tx.select().from(cohorts).where(eq(cohorts.id, id)).limit(1);
    if (!prev) bounce(back, "Поток не найден");
    await tx.update(cohorts).set(values).where(eq(cohorts.id, id));
    const active = await tx
      .select()
      .from(enrollments)
      .where(and(eq(enrollments.cohortId, id), inArray(enrollments.status, [...ACTIVE_ENROLLMENT_STATUSES, "needs_contact"])));
    if (values.status === "cancelled" && prev.status !== "cancelled") {
      for (const enrollment of active) await cancelPendingReminder(tx, enrollment.id);
      cancelled = active.map((enrollment) => enrollment.id);
    } else if (prev.startAt.getTime() !== values.startAt.getTime()) {
      for (const enrollment of active) await scheduleReminder(tx, enrollment.id, values.startAt, clock);
      reschedule = active.map((enrollment) => enrollment.id);
    }
    await writeAudit(tx, { adminUserId: user.id, entity: "cohort", entityId: id, action: "update", diff: { startAt: values.startAt.toISOString(), status: values.status } });
    return id;
  });
  if (reschedule.length) await notifyRescheduled(reschedule);
  if (cancelled.length) await notifyCancelled(cancelled);
  refreshPublic();
  redirect(`/admin/cohorts/${savedId}?saved=1`);
}

export async function duplicateCohort(form: FormData) {
  const user = await requireUser();
  const id = text(form, "id");
  const [src] = await db.select().from(cohorts).where(eq(cohorts.id, id)).limit(1);
  if (!src) bounce("/admin/cohorts", "Поток не найден");
  const [copy] = await db
    .insert(cohorts)
    .values({
      ...src,
      id: undefined,
      title: `${src.title} — повтор`,
      startAt: new Date(src.startAt.getTime() + 7 * 86400000),
      status: "draft",
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .returning();
  await writeAudit(db, { adminUserId: user.id, entity: "cohort", entityId: copy.id, action: "duplicate", diff: { from: id } });
  redirect(`/admin/cohorts/${copy.id}`);
}

export async function saveEnrollment(form: FormData) {
  const user = await requireUser();
  const id = text(form, "id");
  if (!id) {
    try {
      const created = await createEnrollment({
        cohortId: text(form, "cohortId"),
        fullName: text(form, "fullName"),
        phone: text(form, "phone"),
        comment: text(form, "adminNote"),
        consent: form.get("consent") === "on",
        source: "admin",
      });
      const status = text(form, "status") as EnrollmentStatus;
      if (status && status !== "new") {
        await db.update(enrollments).set({ status, updatedAt: new Date() }).where(eq(enrollments.id, created.enrollment.id));
      }
      await writeAudit(db, { adminUserId: user.id, entity: "enrollment", entityId: created.enrollment.id, action: "create" });
      redirect(`/admin/enrollments/${created.enrollment.id}?saved=1`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      bounce("/admin/enrollments/new", error instanceof Error ? error.message : "Не удалось создать запись");
    }
  }
  const status = text(form, "status") as EnrollmentStatus;
  const [prev] = await db.select().from(enrollments).where(eq(enrollments.id, id)).limit(1);
  if (!prev) bounce("/admin/enrollments", "Запись не найдена");
  await db.transaction(async (tx) => {
    await tx.update(enrollments).set({
      status,
      adminNote: text(form, "adminNote"),
      priceDue: integer(form, "priceDue") ?? prev.priceDue,
      updatedAt: new Date(),
    }).where(eq(enrollments.id, id));
    if (status === "declined" && prev.status !== "declined") await cancelPendingReminder(tx, id);
    await writeAudit(tx, { adminUserId: user.id, entity: "enrollment", entityId: id, action: "update", diff: { status } });
  });
  if (status === "confirmed" && prev.status !== "confirmed") {
    const { notifyStudentConfirmed } = await import("@/lib/notify");
    await notifyStudentConfirmed(id);
  }
  revalidatePath(`/admin/enrollments/${id}`);
  redirect(`/admin/enrollments/${id}?saved=1`);
}

export async function confirmFromJournal(form: FormData) {
  await requireUser();
  const id = text(form, "id");
  const back = text(form, "returnTo") === "list" ? "/admin/enrollments" : `/admin/enrollments/${id}`;
  const { confirmEnrollmentFromTelegram } = await import("@/lib/confirm-enrollment");
  const result = await confirmEnrollmentFromTelegram(id);
  revalidatePath("/admin/enrollments");
  revalidatePath(`/admin/enrollments/${id}`);
  if (!result.ok) bounce(back, result.error);
  redirect(`${back}?saved=1`);
}

export async function declineFromJournal(form: FormData) {
  await requireUser();
  const id = text(form, "id");
  const back = text(form, "returnTo") === "list" ? "/admin/enrollments" : `/admin/enrollments/${id}`;
  const { declineEnrollmentFromTelegram } = await import("@/lib/confirm-enrollment");
  const result = await declineEnrollmentFromTelegram(id);
  revalidatePath("/admin/enrollments");
  revalidatePath(`/admin/enrollments/${id}`);
  if (!result.ok) bounce(back, result.error);
  redirect(`${back}?saved=1`);
}

export async function transferEnrollment(form: FormData) {
  const user = await requireUser();
  const id = text(form, "id");
  const cohortId = text(form, "cohortId");
  const clock = await getClock();
  try {
    await db.transaction(async (tx) => {
      const [target] = await tx.select().from(cohorts).where(eq(cohorts.id, cohortId)).for("update").limit(1);
      const [enrollment] = await tx.select().from(enrollments).where(eq(enrollments.id, id)).limit(1);
      if (!target || !enrollment) bounce(`/admin/enrollments/${id}`, "Группа не найдена");
      if (target.status !== "open") bounce(`/admin/enrollments/${id}`, "В эту группу набор закрыт");
      const active = await tx
        .select()
        .from(enrollments)
        .where(and(eq(enrollments.cohortId, target.id), inArray(enrollments.status, [...ACTIVE_ENROLLMENT_STATUSES])));
      const occupied = active.filter((row) => row.id !== enrollment.id).length;
      if (occupied >= target.capacity) bounce(`/admin/enrollments/${id}`, "В выбранной группе нет мест");
      await tx.update(enrollments).set({ cohortId: target.id, updatedAt: new Date() }).where(eq(enrollments.id, id));
      if (enrollment.status !== "declined") await scheduleReminder(tx, id, target.startAt, clock);
      await writeAudit(tx, { adminUserId: user.id, entity: "enrollment", entityId: id, action: "transfer", diff: { cohortId } });
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Не удалось перевести";
    if (isRedirect(error)) throw error;
    bounce(`/admin/enrollments/${id}`, message.includes("enrollments_student_cohort") ? "У слушателя уже есть запись в эту группу" : message);
  }
  redirect(`/admin/enrollments/${id}?saved=1`);
}

export async function addPayment(form: FormData) {
  const user = await requireUser();
  const enrollmentId = text(form, "enrollmentId");
  const amount = integer(form, "amount");
  if (!amount || amount <= 0) bounce(`/admin/enrollments/${enrollmentId}`, "Укажите сумму");
  await db.insert(payments).values({
    enrollmentId,
    amount,
    method: (text(form, "method") || "cash") as PaymentMethod,
    status: text(form, "status") === "pending" ? "pending" : "paid",
    paidAt: new Date(),
    createdBy: user.id,
  });
  await writeAudit(db, { adminUserId: user.id, entity: "payment", entityId: enrollmentId, action: "create", diff: { amount } });
  redirect(`/admin/enrollments/${enrollmentId}?saved=1`);
}

export async function saveSettings(form: FormData) {
  const user = await requireAdmin();
  const contacts = {
    phone: text(form, "phone"),
    phoneDisplay: text(form, "phoneDisplay"),
    telegram: text(form, "telegram"),
    address: text(form, "address"),
    hours: text(form, "hours"),
    legalName: text(form, "legalName"),
    mapUrl: text(form, "mapUrl"),
  };
  const rules = {
    delayMs: integer(form, "delayMs") ?? 12000,
    scrollPercent: integer(form, "scrollPercent") ?? 40,
    dismissDays: integer(form, "dismissDays") ?? 7,
    exitIntent: form.get("exitIntent") === "on",
  };
  await setSetting("contacts", JSON.stringify(contacts));
  await setSetting("reminder_hour", String(integer(form, "reminderHour") ?? 10));
  await setSetting("timezone", text(form, "timezone") || "Asia/Tashkent");
  await setSetting("assistant_rules_json", JSON.stringify(rules));
  await writeAudit(db, { adminUserId: user.id, entity: "settings", entityId: "contacts", action: "update" });
  refreshPublic();
  redirect("/admin/settings?saved=1");
}

export async function bindAdminTelegram() {
  await requireAdmin();
  const token = randomBytes(16).toString("hex");
  await setSetting("admin_bind_token", token);
  redirect("/admin/settings?bind=1");
}

export async function saveTemplate(form: FormData) {
  const user = await requireAdmin();
  const id = text(form, "id");
  await db.update(notificationTemplates).set({ bodyMd: text(form, "bodyMd"), isActive: form.get("isActive") === "on" }).where(eq(notificationTemplates.id, id));
  await writeAudit(db, { adminUserId: user.id, entity: "template", entityId: id, action: "update" });
  redirect("/admin/notifications?saved=1");
}

export async function retryNotification(form: FormData) {
  await requireUser();
  const id = text(form, "id");
  await db.update(notifications).set({ status: "pending", attempts: 0, lastError: null, sendAt: new Date() }).where(eq(notifications.id, id));
  await dispatchDueReminders();
  redirect("/admin/notifications?saved=1");
}

export async function runReminders() {
  await requireAdmin();
  await dispatchDueReminders();
  redirect("/admin/notifications?saved=1");
}

export async function markWaitlist(form: FormData) {
  const user = await requireUser();
  const id = text(form, "id");
  await db.update(waitlist).set({ notifiedAt: new Date() }).where(eq(waitlist.id, id));
  await writeAudit(db, { adminUserId: user.id, entity: "waitlist", entityId: id, action: "notified" });
  redirect("/admin/waitlist?saved=1");
}

export async function loginAdmin(form: FormData) {
  const email = text(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const [user] = await db.select().from(adminUsers).where(eq(adminUsers.email, email)).limit(1);
  const { compare } = await import("bcryptjs");
  const matches = user && user.isActive ? await compare(password, user.passwordHash) : false;
  if (!user || !matches) bounce("/admin/login", "Неверная почта или пароль");
  const secret = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
  if (!secret) bounce("/admin/login", "Не настроен секрет входа");
  const maxAge = 60 * 60 * 12;
  const token = await encode({
    token: { sub: user.id, id: user.id, email: user.email, name: user.email, role: user.role },
    secret,
    maxAge,
  });
  const secure = process.env.NODE_ENV === "production";
  const jar = await cookies();
  jar.set(secure ? "__Secure-next-auth.session-token" : "next-auth.session-token", token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge,
  });
  await db.update(adminUsers).set({ lastLoginAt: new Date() }).where(eq(adminUsers.id, user.id));
  redirect("/admin");
}

export async function setAdminPassword(form: FormData) {
  const password = text(form, "password");
  const confirm = text(form, "passwordConfirm");
  const returnTo = text(form, "returnTo") === "settings" ? "/admin/settings" : "/admin/login";
  if (password.length < 8) bounce(returnTo, "Пароль — не короче 8 символов");
  if (password !== confirm) bounce(returnTo, "Пароли не совпадают");

  const session = await getServerSession(authOptions);
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") || headerList.get("host") || "";
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host);
  if (!session?.user?.id && !local) bounce("/admin/login", "Сначала войдите");

  const { hash } = await import("bcryptjs");
  const passwordHash = await hash(password, 10);
  const [named] = await db.select().from(adminUsers).where(eq(adminUsers.email, ADMIN_EMAIL)).limit(1);
  let id = named?.id;
  if (!id && session?.user?.id) id = session.user.id;
  if (!id) {
    const [legacy] = await db.select().from(adminUsers).where(eq(adminUsers.email, "admin@auditoria.local")).limit(1);
    id = legacy?.id;
  }
  if (id) {
    await db.update(adminUsers).set({ email: ADMIN_EMAIL, passwordHash, role: "admin", isActive: true }).where(eq(adminUsers.id, id));
  } else {
    const [created] = await db.insert(adminUsers).values({ email: ADMIN_EMAIL, passwordHash, role: "admin" }).returning();
    id = created.id;
  }
  await writeAudit(db, { adminUserId: id, entity: "admin_user", entityId: id, action: "set_password" });
  redirect(`${returnTo}?saved=1`);
}

export async function createStaff(form: FormData) {
  const user = await requireAdmin();
  const email = text(form, "email").toLowerCase();
  const password = text(form, "password");
  if (!email.includes("@") || password.length < 8) bounce("/admin/settings", "Почта и пароль от 8 символов");
  const { hash } = await import("bcryptjs");
  await db.insert((await import("@/db/schema")).adminUsers).values({
    email,
    passwordHash: await hash(password, 10),
    role: text(form, "role") === "admin" ? "admin" : "manager",
  });
  await writeAudit(db, { adminUserId: user.id, entity: "admin_user", entityId: email, action: "create" });
  redirect("/admin/settings?saved=1");
}

export async function saveStudent(form: FormData) {
  const user = await requireUser();
  const id = text(form, "id");
  const phone = normalizePhone(text(form, "phone"));
  if (!phone) bounce(`/admin/students/${id}`, "Проверьте телефон");
  await db.update(students).set({ fullName: text(form, "fullName"), phone }).where(eq(students.id, id));
  await writeAudit(db, { adminUserId: user.id, entity: "student", entityId: id, action: "update" });
  redirect(`/admin/students/${id}?saved=1`);
}

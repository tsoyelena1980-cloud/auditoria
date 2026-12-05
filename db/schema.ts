import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const languageEnum = pgEnum("course_language", ["ru", "uz", "en"]);
export const formatEnum = pgEnum("cohort_format", ["offline", "online", "hybrid"]);
export const cohortStatusEnum = pgEnum("cohort_status", [
  "draft",
  "open",
  "closed",
  "running",
  "finished",
  "cancelled",
]);
export const enrollmentStatusEnum = pgEnum("enrollment_status", [
  "new",
  "confirmed",
  "studying",
  "completed",
  "declined",
  "needs_contact",
]);
export const enrollmentSourceEnum = pgEnum("enrollment_source", [
  "assistant_auto",
  "assistant_button",
  "course_page",
  "admin",
  "telegram",
]);
export const paymentMethodEnum = pgEnum("payment_method", [
  "cash",
  "card",
  "transfer",
  "payme",
  "click",
  "uzum",
]);
export const paymentStatusEnum = pgEnum("payment_status", ["pending", "paid", "refunded"]);
export const notificationTypeEnum = pgEnum("notification_type", [
  "REMINDER_1D",
  "CONFIRMATION",
  "CONFIRMATION_TOMORROW",
  "RESCHEDULED",
  "CANCELLED",
]);
export const notificationStatusEnum = pgEnum("notification_status", [
  "pending",
  "sent",
  "failed",
  "cancelled",
  "skipped",
]);
export const adminRoleEnum = pgEnum("admin_role", ["admin", "manager"]);

export const ACTIVE_ENROLLMENT_STATUSES = ["new", "confirmed", "studying"] as const;

export const courses = pgTable("courses", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  shortDescription: text("short_description").notNull().default(""),
  descriptionMd: text("description_md").notNull().default(""),
  programMd: text("program_md").notNull().default(""),
  audience: text("audience").notNull().default(""),
  outcome: text("outcome").notNull().default(""),
  coverImage: text("cover_image"),
  colorCode: text("color_code").notNull().default("#1F3A5F"),
  sortOrder: integer("sort_order").notNull().default(0),
  isPublished: boolean("is_published").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const teachers = pgTable("teachers", {
  id: uuid("id").primaryKey().defaultRandom(),
  fullName: text("full_name").notNull(),
  photo: text("photo"),
  bio: text("bio").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const cohorts = pgTable(
  "cohorts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    teacherId: uuid("teacher_id").references(() => teachers.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    durationWeeks: integer("duration_weeks"),
    lessonsCount: integer("lessons_count"),
    lessonDurationMin: integer("lesson_duration_min"),
    scheduleText: text("schedule_text").notNull().default(""),
    language: languageEnum("language").notNull().default("ru"),
    format: formatEnum("format").notNull().default("offline"),
    address: text("address"),
    room: text("room"),
    onlineUrl: text("online_url"),
    capacity: integer("capacity").notNull().default(12),
    price: integer("price").notNull(),
    earlyPrice: integer("early_price"),
    earlyPriceUntil: timestamp("early_price_until", { withTimezone: true }),
    status: cohortStatusEnum("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("cohorts_course_status_idx").on(t.courseId, t.status), index("cohorts_start_idx").on(t.startAt)],
);

export const students = pgTable(
  "students",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull().unique(),
    telegramChatId: text("telegram_chat_id"),
    telegramUsername: text("telegram_username"),
    telegramActive: boolean("telegram_active").notNull().default(false),
    consentAt: timestamp("consent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("students_telegram_idx").on(t.telegramChatId)],
);

export const enrollments = pgTable(
  "enrollments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "restrict" }),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => cohorts.id, { onDelete: "restrict" }),
    status: enrollmentStatusEnum("status").notNull().default("new"),
    source: enrollmentSourceEnum("source").notNull().default("assistant_button"),
    priceDue: integer("price_due").notNull(),
    tgLinkToken: text("tg_link_token").notNull(),
    tgLinkedAt: timestamp("tg_linked_at", { withTimezone: true }),
    adminNote: text("admin_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("enrollments_student_cohort_uidx").on(t.studentId, t.cohortId),
    uniqueIndex("enrollments_tg_token_uidx").on(t.tgLinkToken),
    index("enrollments_status_idx").on(t.status),
    index("enrollments_created_idx").on(t.createdAt),
  ],
);

export const adminUsers = pgTable("admin_users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: adminRoleEnum("role").notNull().default("manager"),
  isActive: boolean("is_active").notNull().default(true),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
});

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    enrollmentId: uuid("enrollment_id")
      .notNull()
      .references(() => enrollments.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull(),
    method: paymentMethodEnum("method").notNull(),
    status: paymentStatusEnum("status").notNull().default("paid"),
    providerRef: text("provider_ref"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => adminUsers.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("payments_enrollment_idx").on(t.enrollmentId)],
);

export const waitlist = pgTable(
  "waitlist",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    language: languageEnum("language").notNull().default("ru"),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull(),
    telegramChatId: text("telegram_chat_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
  },
  (t) => [index("waitlist_course_idx").on(t.courseId)],
);

export const notificationTemplates = pgTable("notification_templates", {
  id: uuid("id").primaryKey().defaultRandom(),
  type: notificationTypeEnum("type").notNull().unique(),
  bodyMd: text("body_md").notNull(),
  isActive: boolean("is_active").notNull().default(true),
});

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    enrollmentId: uuid("enrollment_id")
      .notNull()
      .references(() => enrollments.id, { onDelete: "cascade" }),
    type: notificationTypeEnum("type").notNull(),
    sendAt: timestamp("send_at", { withTimezone: true }).notNull(),
    status: notificationStatusEnum("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    telegramMessageId: text("telegram_message_id"),
  },
  (t) => [
    uniqueIndex("notifications_enrollment_type_uidx").on(t.enrollmentId, t.type),
    index("notifications_due_idx").on(t.status, t.sendAt),
  ],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    adminUserId: uuid("admin_user_id").references(() => adminUsers.id, { onDelete: "set null" }),
    entity: text("entity").notNull(),
    entityId: text("entity_id").notNull().default(""),
    action: text("action").notNull(),
    diffJson: jsonb("diff_json"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_created_idx").on(t.createdAt)],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default(""),
});

export const coursesRelations = relations(courses, ({ many }) => ({
  cohorts: many(cohorts),
  waitlist: many(waitlist),
}));

export const teachersRelations = relations(teachers, ({ many }) => ({
  cohorts: many(cohorts),
}));

export const cohortsRelations = relations(cohorts, ({ one, many }) => ({
  course: one(courses, { fields: [cohorts.courseId], references: [courses.id] }),
  teacher: one(teachers, { fields: [cohorts.teacherId], references: [teachers.id] }),
  enrollments: many(enrollments),
}));

export const studentsRelations = relations(students, ({ many }) => ({
  enrollments: many(enrollments),
}));

export const enrollmentsRelations = relations(enrollments, ({ one, many }) => ({
  student: one(students, { fields: [enrollments.studentId], references: [students.id] }),
  cohort: one(cohorts, { fields: [enrollments.cohortId], references: [cohorts.id] }),
  payments: many(payments),
  notifications: many(notifications),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  enrollment: one(enrollments, { fields: [payments.enrollmentId], references: [enrollments.id] }),
  author: one(adminUsers, { fields: [payments.createdBy], references: [adminUsers.id] }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  enrollment: one(enrollments, { fields: [notifications.enrollmentId], references: [enrollments.id] }),
}));

export const waitlistRelations = relations(waitlist, ({ one }) => ({
  course: one(courses, { fields: [waitlist.courseId], references: [courses.id] }),
}));

export type Course = typeof courses.$inferSelect;
export type Teacher = typeof teachers.$inferSelect;
export type Cohort = typeof cohorts.$inferSelect;
export type Student = typeof students.$inferSelect;
export type Enrollment = typeof enrollments.$inferSelect;
export type AdminRole = (typeof adminRoleEnum.enumValues)[number];
export type CohortStatus = (typeof cohortStatusEnum.enumValues)[number];
export type EnrollmentStatus = (typeof enrollmentStatusEnum.enumValues)[number];
export type EnrollmentSource = (typeof enrollmentSourceEnum.enumValues)[number];
export type CourseLanguage = (typeof languageEnum.enumValues)[number];
export type CohortFormat = (typeof formatEnum.enumValues)[number];
export type PaymentMethod = (typeof paymentMethodEnum.enumValues)[number];
export type NotificationType = (typeof notificationTypeEnum.enumValues)[number];

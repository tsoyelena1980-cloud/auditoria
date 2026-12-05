import { hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, pool } from "./index";
import {
  adminUsers,
  cohorts,
  courses,
  enrollments,
  notificationTemplates,
  payments,
  settings,
  students,
  teachers,
} from "./schema";
import { defaultAssistantRules, defaultContacts } from "@/lib/settings";
import { scheduleReminder } from "@/lib/reminders";
import { zonedToUtc } from "@/lib/time";
import { randomBytes } from "node:crypto";

const TZ = "Asia/Tashkent";

const courseSeed = [
  {
    slug: "finance",
    title: "Финансы",
    outcome: "Бюджет, кредиты и накопления — на своих цифрах",
    shortDescription: "8 недель. Раз в неделю разбираем бюджет, кредиты и накопления. Группа до 12 человек.",
    audience: "Взрослым, которые ведут семейные или личные деньги и хотят видеть переплату по кредиту до подписания договора.",
    colorCode: "#2F5D46",
    coverImage: "/media/photos/students-listening.jpg",
    sortOrder: 1,
    descriptionMd: "На занятии считаем ваши доходы, обязательные платежи и срок кредита. Общих историй «как стать богатым» нет.",
    programMd: `## Программа
- Неделя 1. Доходы и обязательные расходы
- Неделя 2. Бюджет на месяц
- Неделя 3. Подушка и цели на год
- Неделя 4. Кредит: ставка, переплата, досрочное погашение
- Неделя 5. Карты и переводы
- Неделя 6. Семейный бюджет
- Неделя 7. Разбор своих цифр
- Неделя 8. Таблица на 12 месяцев`,
  },
  {
    slug: "english",
    title: "Английский язык",
    outcome: "Английский для работы: переписка, созвоны, собеседование",
    shortDescription: "10 недель, два вечера в неделю. Письма, созвоны и собеседование — на рабочих формулировках.",
    audience: "Тем, кто уже читает простое письмо и хочет говорить на работе без длинной паузы. Уровень уточняем на записи.",
    colorCode: "#1F3A5F",
    coverImage: "/media/photos/lesson-discussion.jpg",
    sortOrder: 2,
    descriptionMd: "Каждое занятие — письмо, короткий созвон или ответ на вопрос с собеседования. Домашнее задание проверяет преподаватель.",
    programMd: `## Программа
- Недели 1–2. Письмо коллеге и клиенту
- Недели 3–4. Созвон: начало, уточнение, завершение
- Недели 5–6. Встреча и повестка
- Недели 7–8. Собеседование
- Недели 9–10. Свой рабочий разговор, запись и разбор`,
  },
  {
    slug: "math",
    title: "Математика",
    outcome: "Проценты, данные и уверенные расчёты",
    shortDescription: "8 недель по субботам. Проценты, таблицы и оценки, которые встречаются в работе и в школьных задачах.",
    audience: "Взрослым, которым нужно спокойно считать проценты, читать таблицу и помогать ребёнку со школьной математикой.",
    colorCode: "#3B3F46",
    coverImage: "/media/photos/teacher-classroom.jpg",
    sortOrder: 3,
    descriptionMd: "Считаем на бумаге и в таблице. Формула появляется только после задачи, в которой она нужна.",
    programMd: `## Программа
- Неделя 1. Проценты и доли
- Неделя 2. Скидка, налог, комиссия
- Неделя 3. Среднее и разброс на простом примере
- Неделя 4. Таблицы
- Неделя 5. Графики: что видно и чего на графике нет
- Неделя 6. Школьные задачи, которые спрашивают дома
- Неделя 7. Своя таблица
- Неделя 8. Итоговый расчёт`,
  },
  {
    slug: "ai",
    title: "Основы ИИ",
    outcome: "Рабочие задачи с нейросетями: письма, таблицы, проверка фактов",
    shortDescription: "6 недель, два вечера. На занятии — одна задача с работы. Отдельно учимся проверять ответ.",
    audience: "Тем, кто уже открывал чат с моделью и хочет использовать его в письмах, сводках и таблицах, не выдавая выдумку за факт.",
    colorCode: "#9A4A2E",
    coverImage: "/media/photos/lecture-hall.jpg",
    sortOrder: 4,
    descriptionMd: "Модель пишет черновик. Слушатель сверяет имена, числа и источники. На курсе нет обещаний «заменить профессию».",
    programMd: `## Программа
- Неделя 1. Где модель помогает и где выдумывает
- Неделя 2. Письмо и краткая сводка
- Неделя 3. Таблица из заметок
- Неделя 4. Проверка ответа: что спросить и что открыть самому
- Неделя 5. Свой порядок работы на неделю
- Неделя 6. Одна задача с работы и список проверок`,
  },
] as const;

const templates: { type: "REMINDER_1D" | "CONFIRMATION" | "CONFIRMATION_TOMORROW" | "RESCHEDULED" | "CANCELLED"; body: string }[] = [
  {
    type: "REMINDER_1D",
    body: `{name}, завтра первое занятие.

{course}
{date} в {time}
{address}
Преподаватель: {teacher}

Возьмите тетрадь. Вопросы: {admin_phone}`,
  },
  {
    type: "CONFIRMATION",
    body: `{name}, запись подтверждена.

{course}
Старт: {date} в {time}
{address}
Преподаватель: {teacher}

Накануне пришлём напоминание. Вопросы: {admin_phone}`,
  },
  {
    type: "CONFIRMATION_TOMORROW",
    body: `{name}, ждём вас {date} в {time}.

{course}
{address}
Преподаватель: {teacher}

Возьмите тетрадь. Вопросы: {admin_phone}`,
  },
  {
    type: "RESCHEDULED",
    body: `{name}, занятие перенесено.

{course}
Новая дата: {date} в {time}
{address}
Преподаватель: {teacher}

Вопросы: {admin_phone}`,
  },
  {
    type: "CANCELLED",
    body: `{name}, поток «{course}» отменён.

Можно выбрать другую группу на сайте: {link}
Если уже оплатили — позвоните: {admin_phone}`,
  },
];

export async function seed() {
  const email = (process.env.SEED_ADMIN_EMAIL || "tsoyelena1980@gmail.com").toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || "auditoria-admin";
  const passwordHash = await hash(password, 10);
  const legacyEmail = "admin@auditoria.local";
  if (email !== legacyEmail) {
    const [current] = await db.select().from(adminUsers).where(eq(adminUsers.email, email)).limit(1);
    if (!current) {
      await db.update(adminUsers).set({ email, role: "admin" }).where(eq(adminUsers.email, legacyEmail));
    }
  }
  await db.insert(adminUsers).values({ email, passwordHash, role: "admin" }).onConflictDoNothing();
  await db.insert(settings).values([
    { key: "timezone", value: TZ },
    { key: "reminder_hour", value: "10" },
    { key: "contacts", value: JSON.stringify(defaultContacts) },
    { key: "assistant_rules_json", value: JSON.stringify(defaultAssistantRules) },
    { key: "admin_telegram_chat_id", value: "" },
    { key: "admin_bind_token", value: "" },
  ]).onConflictDoNothing();
  for (const template of templates) {
    await db.insert(notificationTemplates).values({ type: template.type, bodyMd: template.body, isActive: true }).onConflictDoNothing();
  }

  const [existing] = await db.select().from(courses).limit(1);
  if (existing) {
    console.log("Демо-курсы уже есть. Администратор и шаблоны проверены.");
    return;
  }

  const teacherRows = await db.insert(teachers).values([
    { fullName: "Бахтиёр Юсупов", bio: "Двенадцать лет считает семейные бюджеты и кредиты до подписи в договоре. На занятии переплата, подушка и накопления разбираются на цифрах группы, а не на выдуманном примере.", photo: "/media/teachers/teacher-yusupov.jpg" },
    { fullName: "Нигора Каримова", bio: "Восемь лет ведёт деловой английский, до этого переводила в банке переговоры и письма. Учит ответить на созвоне и написать так, чтобы вопрос закрылся с первого письма.", photo: "/media/teachers/teacher-karimova.jpg" },
    { fullName: "Малика Абдуллаева", bio: "Преподавала математику в академическом лицее, теперь считает проценты и таблицы со взрослыми. После курса человек читает скидку, график и школьную задачу без догадок.", photo: "/media/teachers/teacher-abdullaeva.jpg" },
    { fullName: "Тимур Саидов", bio: "Показывает, как закрыть рабочей нейросетью письмо, сводку и таблицу — и где она уверенно выдумывает. Каждое занятие начинается с задачи участника, без лекции про устройство моделей.", photo: "/media/teachers/teacher-saidov.jpg" },
  ]).returning();
  const [financeT, englishT, mathT, aiT] = teacherRows;
  const courseRows = await db.insert(courses).values(courseSeed.map((course) => ({ ...course, isPublished: true }))).returning();
  const bySlug = Object.fromEntries(courseRows.map((course) => [course.slug, course]));

  const early = (y: number, m: number, d: number) => zonedToUtc(y, m, d, 23, 59, TZ);
  const cohortRows = await db.insert(cohorts).values([
    {
      courseId: bySlug.english.id, teacherId: englishT.id, title: "Поток № 7",
      startAt: zonedToUtc(2027, 1, 12, 18, 30, TZ), durationWeeks: 10, lessonsCount: 20, lessonDurationMin: 90,
      scheduleText: "Пн и чт, 18:30", language: "ru", format: "offline",
      address: defaultContacts.address, room: "204", capacity: 12, price: 1800000, earlyPrice: 1500000,
      earlyPriceUntil: early(2026, 12, 28), status: "open",
    },
    {
      courseId: bySlug.english.id, teacherId: englishT.id, title: "Поток № 8",
      startAt: zonedToUtc(2026, 12, 6, 18, 30, TZ), durationWeeks: 10, lessonsCount: 20, lessonDurationMin: 90,
      scheduleText: "Вт и пт, 18:30", language: "ru", format: "online",
      onlineUrl: null, capacity: 12, price: 1600000, earlyPrice: null, status: "open",
    },
    {
      courseId: bySlug.finance.id, teacherId: financeT.id, title: "Поток № 4",
      startAt: zonedToUtc(2027, 1, 14, 19, 0, TZ), durationWeeks: 8, lessonsCount: 8, lessonDurationMin: 90,
      scheduleText: "Среда, 19:00", language: "ru", format: "offline",
      address: defaultContacts.address, room: "206", capacity: 12, price: 1400000, earlyPrice: 1200000,
      earlyPriceUntil: early(2026, 12, 30), status: "open",
    },
    {
      courseId: bySlug.math.id, teacherId: mathT.id, title: "Поток № 3",
      startAt: zonedToUtc(2027, 1, 17, 11, 0, TZ), durationWeeks: 8, lessonsCount: 8, lessonDurationMin: 90,
      scheduleText: "Суббота, 11:00", language: "ru", format: "offline",
      address: defaultContacts.address, room: "301", capacity: 12, price: 1200000, earlyPrice: 1000000,
      earlyPriceUntil: early(2027, 1, 5), status: "open",
    },
    {
      courseId: bySlug.ai.id, teacherId: aiT.id, title: "Поток № 2",
      startAt: zonedToUtc(2027, 1, 19, 18, 30, TZ), durationWeeks: 6, lessonsCount: 12, lessonDurationMin: 90,
      scheduleText: "Вт и пт, 18:30", language: "ru", format: "hybrid",
      address: defaultContacts.address, room: "302", onlineUrl: null, capacity: 12, price: 1600000, earlyPrice: 1400000,
      earlyPriceUntil: early(2027, 1, 8), status: "open",
    },
    {
      courseId: bySlug.english.id, teacherId: englishT.id, title: "Поток № 9",
      startAt: zonedToUtc(2027, 1, 24, 18, 30, TZ), durationWeeks: 10, lessonsCount: 20, lessonDurationMin: 90,
      scheduleText: "Пн и чт, 18:30", language: "uz", format: "offline",
      address: defaultContacts.address, room: "204", capacity: 10, price: 1800000, status: "open",
    },
    {
      courseId: bySlug.finance.id, teacherId: financeT.id, title: "Черновик, февраль",
      startAt: zonedToUtc(2027, 2, 4, 19, 0, TZ), durationWeeks: 8, lessonsCount: 8, lessonDurationMin: 90,
      scheduleText: "Среда, 19:00", language: "ru", format: "offline",
      address: defaultContacts.address, room: "206", capacity: 12, price: 1400000, status: "draft",
    },
  ]).returning();

  const full = cohortRows.find((row) => row.title === "Поток № 9");
  const main = cohortRows.find((row) => row.title === "Поток № 7");
  if (full) {
    for (let i = 1; i <= full.capacity; i += 1) {
      const [student] = await db.insert(students).values({
        fullName: `Слушатель ${i}`,
        phone: `+99890${String(i).padStart(7, "0")}`,
        consentAt: new Date(),
      }).returning();
      const [enrollment] = await db.insert(enrollments).values({
        studentId: student.id,
        cohortId: full.id,
        status: "confirmed",
        source: "admin",
        priceDue: full.price,
        tgLinkToken: randomBytes(16).toString("hex"),
      }).returning();
      await scheduleReminder(db, enrollment.id, full.startAt, { hour: 10, tz: TZ });
    }
  }
  if (main) {
    const [student] = await db.insert(students).values({
      fullName: "Дилноза Рахимова",
      phone: "+998901112233",
      consentAt: new Date(),
    }).returning();
    const [enrollment] = await db.insert(enrollments).values({
      studentId: student.id,
      cohortId: main.id,
      status: "new",
      source: "course_page",
      priceDue: 1500000,
      tgLinkToken: randomBytes(16).toString("hex"),
      adminNote: "Комментарий: удобнее группа после 18:00",
    }).returning();
    await scheduleReminder(db, enrollment.id, main.startAt, { hour: 10, tz: TZ });
    const [admin] = await db.select().from(adminUsers).where(eq(adminUsers.email, email)).limit(1);
    await db.insert(payments).values({
      enrollmentId: enrollment.id,
      amount: 500000,
      method: "transfer",
      status: "paid",
      paidAt: new Date(),
      createdBy: admin?.id,
    });
  }
  console.log(`Готово. Вход в журнал: ${email} / ${password}`);
}

const isMain = process.argv[1]?.replace(/\\/g, "/").includes("/db/seed");
if (isMain) {
  seed()
    .then(async () => {
      await pool.end();
    })
    .catch(async (error) => {
      console.error(error);
      await pool.end();
      process.exit(1);
    });
}

import { InlineKeyboard, Keyboard, type Bot } from "grammy";
import { confirmEnrollmentFromTelegram, declineEnrollmentFromTelegram } from "./confirm-enrollment";
import { EnrollError, createEnrollment } from "./enroll";
import { getRawBot, miniAppUrl } from "./telegram-api";
import { contactsText, coursesText, openCohorts, scheduleText } from "./telegram-catalog";
import { linkStudentToken, listByChat } from "./telegram-link";
import { markAbsent } from "./reminders";
import { getSetting } from "./settings";

function botMenu() {
  const keyboard = new Keyboard();
  const app = miniAppUrl();
  if (app) keyboard.webApp("Записаться", app).row();
  else keyboard.text("Записаться").row();
  return keyboard.text("Расписание").text("Мои записи").row().text("Курсы").text("Контакты").resized().persistent();
}

const menuLabels = new Set(["Записаться", "Расписание", "Мои записи", "Курсы", "Контакты"]);

type Draft = { step: "name"; cohortId: string } | { step: "phone"; cohortId: string; fullName: string };

const drafts = new Map<number, Draft>();

export const botCommands = [
  { command: "schedule", description: "Ближайшие группы" },
  { command: "courses", description: "Направления" },
  { command: "my", description: "Мои записи" },
  { command: "contacts", description: "Адрес и телефон" },
  { command: "help", description: "Что умеет бот" },
];

const wired = new WeakSet<Bot>();

export function getBot() {
  const bot = getRawBot();
  if (!bot) return null;
  if (!wired.has(bot)) {
    wire(bot);
    wired.add(bot);
  }
  return bot;
}

async function replyMine(ctx: { chat?: { id: number }; reply: (text: string, extra?: object) => Promise<unknown> }) {
  if (!ctx.chat) return;
  const lines = await listByChat(ctx.chat.id);
  await ctx.reply(lines.length ? lines.join("\n\n") : "Активных записей не найдено. Если записывались, откройте ссылку из талона.", {
    reply_markup: botMenu(),
  });
}

async function offerCohorts(ctx: { chat?: { id: number }; reply: (text: string, extra?: object) => Promise<unknown> }) {
  const rows = await openCohorts();
  if (!rows.length) {
    await ctx.reply("Открытых групп сейчас нет.", { reply_markup: botMenu() });
    return;
  }
  const keyboard = new InlineKeyboard();
  for (const row of rows) keyboard.text(row.label, `enroll:${row.id}`).row();
  await ctx.reply("Выберите группу. После заявки администратор получит её в этот бот и подтвердит.", { reply_markup: keyboard });
}

function wire(bot: Bot) {
  bot.command("start", async (ctx) => {
    const payload = typeof ctx.match === "string" ? ctx.match.trim() : "";
    if (!payload) {
      const site = process.env.APP_URL || "";
      const app = miniAppUrl();
      if (ctx.chat && app) {
        await ctx.api.setChatMenuButton({
          chat_id: ctx.chat.id,
          menu_button: { type: "web_app", text: "Записаться", web_app: { url: app } },
        });
      }
      await ctx.reply(
        `Это бот учебного центра «Аудитория». Кнопка «Записаться» открывает форму: группа, имя и телефон.${site ? `\nСайт: ${site}` : ""}`,
        { reply_markup: botMenu() },
      );
      return;
    }
    if (!ctx.chat) return;
    const linked = await linkStudentToken(payload, ctx.chat.id, ctx.from?.username);
    if (linked.kind === "admin") {
      const app = miniAppUrl();
      if (app) {
        await ctx.api.setChatMenuButton({
          chat_id: ctx.chat.id,
          menu_button: { type: "web_app", text: "Записаться", web_app: { url: app } },
        });
      }
      await ctx.reply("Чат администратора привязан. Сюда будут приходить заявки и утренняя сводка. Кнопка «Записаться» — форма для слушателей.");
      return;
    }
    if (linked.kind === "expired") {
      await ctx.reply("Срок ссылки истёк — 7 дней. Оформите запись на сайте ещё раз.");
      return;
    }
    if (linked.kind === "student") {
      if (!linked.delivered) {
        await ctx.reply("Telegram привязан. Подтверждение не отправилось — заявка есть у администратора.");
      }
      return;
    }
    await ctx.reply("Ссылка недействительна. Оформите запись на сайте ещё раз.");
  });

  bot.command("my", replyMine);
  bot.hears("Мои записи", replyMine);
  bot.command("schedule", async (ctx) => ctx.reply(await scheduleText(), { reply_markup: botMenu() }));
  bot.hears("Расписание", async (ctx) => ctx.reply(await scheduleText(), { reply_markup: botMenu() }));
  bot.command("courses", async (ctx) => ctx.reply(await coursesText(), { reply_markup: botMenu() }));
  bot.hears("Курсы", async (ctx) => ctx.reply(await coursesText(), { reply_markup: botMenu() }));
  bot.command("contacts", async (ctx) => ctx.reply(await contactsText(), { reply_markup: botMenu() }));
  bot.hears("Контакты", async (ctx) => ctx.reply(await contactsText(), { reply_markup: botMenu() }));
  bot.command("help", async (ctx) => {
    await ctx.reply(
      "Записаться — форма в том же виде, что и сайт. Заявка придёт администратору.\nКогда администратор подтвердит, сообщение придёт в этот чат.\nРасписание — ближайшие группы.\nМои записи — курсы, к которым привязан этот чат.",
      { reply_markup: botMenu() },
    );
  });
  bot.command("enroll", offerCohorts);
  bot.hears("Записаться", async (ctx) => {
    if (ctx.chat) drafts.delete(ctx.chat.id);
    await offerCohorts(ctx);
  });

  bot.callbackQuery(/^enroll:(.+)$/, async (ctx) => {
    const cohortId = ctx.match?.[1] ?? "";
    if (!ctx.chat) return;
    drafts.set(ctx.chat.id, { step: "name", cohortId });
    await ctx.answerCallbackQuery();
    await ctx.reply("Как к вам обращаться? Напишите имя и фамилию.");
  });

  bot.on("message:text", async (ctx) => {
    const text = ctx.message.text.trim();
    if (!ctx.chat || text.startsWith("/") || menuLabels.has(text)) return;
    const draft = drafts.get(ctx.chat.id);
    if (!draft) return;
    if (draft.step === "name") {
      if (text.length < 2) {
        await ctx.reply("Напишите имя и фамилию.");
        return;
      }
      drafts.set(ctx.chat.id, { step: "phone", cohortId: draft.cohortId, fullName: text });
      await ctx.reply("Напишите телефон. Отправляя номер, вы соглашаетесь на обработку данных для записи.");
      return;
    }
    try {
      const created = await createEnrollment({
        cohortId: draft.cohortId,
        fullName: draft.fullName,
        phone: text,
        consent: true,
        source: "telegram",
        comment: "Заявка из Telegram",
        telegram: { chatId: String(ctx.chat.id), username: ctx.from?.username },
        holdConfirmation: true,
      });
      drafts.delete(ctx.chat.id);
      await ctx.reply(
        created.already
          ? "Эта заявка уже есть. Администратору отправили её ещё раз. Подтверждение придёт в этот чат."
          : "Заявку передали администратору. Когда её подтвердят, сообщение придёт в этот чат.",
        { reply_markup: botMenu() },
      );
    } catch (error) {
      const message = error instanceof EnrollError ? error.message : "Не удалось записать. Проверьте телефон и попробуйте ещё раз.";
      await ctx.reply(message);
    }
  });

  bot.callbackQuery(/^confirm:(.+)$/, async (ctx) => {
    const enrollmentId = ctx.match?.[1] ?? "";
    const adminChat = await getSetting("admin_telegram_chat_id");
    if (!ctx.chat || adminChat !== String(ctx.chat.id)) {
      await ctx.answerCallbackQuery({ text: "Подтверждать может только администратор" });
      return;
    }
    const result = await confirmEnrollmentFromTelegram(enrollmentId);
    await ctx.answerCallbackQuery({ text: result.ok ? "Отправили слушателю" : result.error });
    if (result.ok) await ctx.reply("Подтверждение ушло в чат слушателя.");
  });

  bot.callbackQuery(/^decline:(.+)$/, async (ctx) => {
    const enrollmentId = ctx.match?.[1] ?? "";
    const adminChat = await getSetting("admin_telegram_chat_id");
    if (!ctx.chat || adminChat !== String(ctx.chat.id)) {
      await ctx.answerCallbackQuery({ text: "Отклонять может только администратор" });
      return;
    }
    const result = await declineEnrollmentFromTelegram(enrollmentId);
    await ctx.answerCallbackQuery({ text: result.ok ? "Слушателю отправили отказ" : result.error });
    if (result.ok) await ctx.reply("Отказ ушёл в чат слушателя.");
  });

  bot.callbackQuery(/^absent:(.+)$/, async (ctx) => {
    const enrollmentId = ctx.match?.[1] ?? "";
    const chatId = ctx.chat ? String(ctx.chat.id) : "";
    const result = await markAbsent(enrollmentId, chatId);
    await ctx.answerCallbackQuery({ text: result.ok ? "Передали администратору" : "Запись не найдена" });
    if (result.ok) await ctx.reply("Сообщили администратору. С вами свяжутся.");
  });
}

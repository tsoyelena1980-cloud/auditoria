import { miniAppUrl } from "../lib/telegram-api";
import { botCommands, getBot } from "../lib/telegram-bot";

async function main() {
  process.loadEnvFile();
  const bot = getBot();
  if (!bot) {
    console.error("Задайте TELEGRAM_BOT_TOKEN в .env. Токен выдаёт @BotFather: /newbot, имя «Аудитория», адрес вида auditoria_center_bot.");
    process.exit(1);
  }
  const me = await bot.api.getMe();
  await bot.api.setMyCommands(botCommands);
  const app = miniAppUrl();
  if (app) {
    await bot.api.setChatMenuButton({
      menu_button: { type: "web_app", text: "Записаться", web_app: { url: app } },
    });
  }
  const webapp = process.env.WEBAPP_URL || "";
  const hosted = webapp.startsWith("https://") && !/localhost|127\.0\.0\.1|trycloudflare|loca\.lt/.test(webapp);
  if (hosted) {
    console.log(`Бот @${me.username} принимает сообщения на сайте. Локальный приём не запущен.`);
    return;
  }
  await bot.api.deleteWebhook();
  console.log(`Бот @${me.username} слушает сообщения. Остановите процесс, когда закончите локальную проверку.`);
  await bot.start();
}

main();

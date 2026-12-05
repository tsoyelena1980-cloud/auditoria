import { Bot, GrammyError } from "grammy";

export type ReplyMarkup = {
  inline_keyboard: { text: string; callback_data?: string; url?: string }[][];
};

const globalBot = globalThis as unknown as { __auditoriaBot?: Bot };

export function getRawBot() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  if (!globalBot.__auditoriaBot) globalBot.__auditoriaBot = new Bot(token);
  return globalBot.__auditoriaBot;
}

export function miniAppUrl() {
  const base = process.env.WEBAPP_URL || "";
  if (!base.startsWith("https://")) return null;
  return `${base.replace(/\/$/, "")}/tg`;
}

export function telegramDeepLink(token: string | null | undefined) {
  const username = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "");
  if (!username || !token) return null;
  return `https://t.me/${username}?start=${token}`;
}

export function adminBindLink(token: string) {
  const username = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "");
  if (!username || !token) return null;
  return `https://t.me/${username}?start=admin_${token}`;
}

export async function sendText(chatId: string, text: string, replyMarkup?: ReplyMarkup) {
  const bot = getRawBot();
  if (!bot) {
    return { ok: false as const, error: "no_token", code: undefined as number | undefined, messageId: undefined as number | undefined };
  }
  try {
    const message = await bot.api.sendMessage(
      chatId,
      text,
      replyMarkup ? { reply_markup: replyMarkup as never } : undefined,
    );
    return { ok: true as const, error: null, code: undefined, messageId: message.message_id as number | undefined };
  } catch (error) {
    if (error instanceof GrammyError) {
      return { ok: false as const, error: error.description, code: error.error_code, messageId: undefined };
    }
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "send failed",
      code: undefined,
      messageId: undefined,
    };
  }
}

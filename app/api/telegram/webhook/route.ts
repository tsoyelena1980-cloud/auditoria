import { getBot } from "@/lib/telegram-bot";
import { webhookCallback } from "grammy";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production" && !process.env.TELEGRAM_WEBHOOK_SECRET) {
    return new Response("webhook secret is not set", { status: 500 });
  }
  const bot = getBot();
  if (!bot) return new Response("bot is not configured", { status: 503 });
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  return webhookCallback(bot, "std/http", secret ? { secretToken: secret } : undefined)(req);
}

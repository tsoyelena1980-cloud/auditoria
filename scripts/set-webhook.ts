async function main() {
  process.loadEnvFile();
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const url = `${process.env.APP_URL}/api/telegram/webhook`;
  if (!token || !secret || !process.env.APP_URL) {
    console.error("Нужны TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET и APP_URL");
    process.exit(1);
  }
  const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url, secret_token: secret }),
  });
  console.log(await response.text());
}

main();

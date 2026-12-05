import { createHmac, timingSafeEqual } from "node:crypto";

export type WebAppUser = {
  id: number;
  username?: string;
  name: string;
};

export function readWebAppUser(initData: string): WebAppUser | null {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !initData) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const dataCheck = [...params.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const check = createHmac("sha256", secret).update(dataCheck).digest("hex");
  const left = Buffer.from(check);
  const right = Buffer.from(hash);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  const authDate = Number(params.get("auth_date"));
  if (!authDate || Date.now() / 1000 - authDate > 60 * 60 * 24) return null;
  let user: { id?: number; username?: string; first_name?: string; last_name?: string };
  try {
    user = JSON.parse(params.get("user") || "null");
  } catch {
    return null;
  }
  if (!user?.id) return null;
  return {
    id: user.id,
    username: user.username,
    name: [user.first_name, user.last_name].filter(Boolean).join(" "),
  };
}

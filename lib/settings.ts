import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";

export async function getSetting(key: string) {
  const [row] = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string) {
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

export async function getJsonSetting<T>(key: string, fallback: T): Promise<T> {
  const raw = await getSetting(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export type CenterContacts = {
  phone: string;
  phoneDisplay: string;
  telegram: string;
  address: string;
  hours: string;
  legalName: string;
  mapUrl: string;
};

export const defaultContacts: CenterContacts = {
  phone: "+998712000000",
  phoneDisplay: "+998 71 200 00 00",
  telegram: "https://t.me/auditoria_center_bot",
  address: "Ташкент, ул. Амира Темура, 108",
  hours: "Пн–сб, 10:00–20:00",
  legalName: "Учебный центр «Аудитория»",
  mapUrl: "https://yandex.uz/maps/?text=%D0%A2%D0%B0%D1%88%D0%BA%D0%B5%D0%BD%D1%82%20%D1%83%D0%BB%D0%B8%D1%86%D0%B0%20%D0%90%D0%BC%D0%B8%D1%80%D0%B0%20%D0%A2%D0%B5%D0%BC%D1%83%D1%80%D0%B0%20108",
};

export type AssistantRules = {
  delayMs: number;
  scrollPercent: number;
  dismissDays: number;
  exitIntent: boolean;
};

export const defaultAssistantRules: AssistantRules = {
  delayMs: 12000,
  scrollPercent: 40,
  dismissDays: 7,
  exitIntent: true,
};

export async function getClock() {
  const tz = (await getSetting("timezone")) || process.env.APP_TIMEZONE || "Asia/Tashkent";
  const hourRaw = Number((await getSetting("reminder_hour")) || "10");
  const hour = Number.isFinite(hourRaw) ? Math.min(23, Math.max(0, hourRaw)) : 10;
  return { tz, hour };
}

export async function getContacts() {
  return getJsonSetting<CenterContacts>("contacts", defaultContacts);
}

export async function getAssistantRules() {
  const rules = await getJsonSetting<AssistantRules>("assistant_rules_json", defaultAssistantRules);
  return {
    delayMs: Number(rules.delayMs) || defaultAssistantRules.delayMs,
    scrollPercent: Number(rules.scrollPercent) || defaultAssistantRules.scrollPercent,
    dismissDays: Number(rules.dismissDays) || defaultAssistantRules.dismissDays,
    exitIntent: rules.exitIntent !== false,
  };
}

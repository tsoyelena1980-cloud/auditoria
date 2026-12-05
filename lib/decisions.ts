import { computeReminderSendAt } from "./time";

export type PriceFields = {
  price: number;
  earlyPrice: number | null;
  earlyPriceUntil: Date | null;
};

export function currentPrice(cohort: PriceFields, now = new Date()) {
  if (cohort.earlyPrice != null && cohort.earlyPriceUntil && cohort.earlyPriceUntil.getTime() > now.getTime()) {
    return cohort.earlyPrice;
  }
  return cohort.price;
}

export type ReminderSnapshot = {
  status: string;
  sendAt: Date;
};

/**
 * Напоминание за сутки уходит утром. Если до старта меньше 36 часов
 * и утреннее окно уже прошло, подтверждение и напоминание — одно сообщение.
 */
export function confirmationKind(
  startAt: Date,
  reminder: ReminderSnapshot | null,
  now = new Date(),
): "CONFIRMATION" | "CONFIRMATION_TOMORROW" {
  const within36h = startAt.getTime() - now.getTime() < 36 * 60 * 60 * 1000;
  const wontSend =
    !reminder ||
    reminder.status === "skipped" ||
    reminder.status === "cancelled" ||
    reminder.status === "failed" ||
    reminder.sendAt.getTime() <= now.getTime();
  if (within36h && startAt.getTime() > now.getTime() && wontSend) return "CONFIRMATION_TOMORROW";
  return "CONFIRMATION";
}

export function decideReminderUpdate(
  existing: ReminderSnapshot | null,
  newSendAt: Date,
  now = new Date(),
): { action: "insert" | "update" | "keep"; status?: "pending" | "skipped" } {
  const nextStatus = newSendAt.getTime() <= now.getTime() ? "skipped" : "pending";
  if (!existing) return { action: "insert", status: nextStatus };
  if (existing.status === "sent") {
    if (nextStatus === "pending" && newSendAt.getTime() > existing.sendAt.getTime()) {
      return { action: "update", status: "pending" };
    }
    return { action: "keep" };
  }
  return { action: "update", status: nextStatus };
}

export function reminderSendAt(startAt: Date, hour: number, timeZone: string) {
  return computeReminderSendAt(startAt, hour, timeZone);
}

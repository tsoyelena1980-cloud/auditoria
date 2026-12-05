import { describe, expect, it } from "vitest";
import { confirmationKind, currentPrice, decideReminderUpdate } from "./decisions";
import { computeReminderSendAt, zonedToUtc } from "./time";

const TZ = "Asia/Tashkent";

describe("computeReminderSendAt", () => {
  it("ставит 10:00 Ташкента накануне вечернего старта", () => {
    const start = zonedToUtc(2027, 1, 12, 18, 30, TZ);
    expect(start.toISOString()).toBe("2027-01-12T13:30:00.000Z");
    const send = computeReminderSendAt(start, 10, TZ);
    expect(send.toISOString()).toBe("2027-01-11T05:00:00.000Z");
  });

  it("берёт местную дату, если старт вскоре после полуночи", () => {
    const start = zonedToUtc(2027, 1, 12, 0, 30, TZ);
    expect(start.toISOString()).toBe("2027-01-11T19:30:00.000Z");
    const send = computeReminderSendAt(start, 10, TZ);
    expect(send.toISOString()).toBe("2027-01-11T05:00:00.000Z");
  });

  it("перенос на более позднюю дату сдвигает send_at", () => {
    const first = computeReminderSendAt(zonedToUtc(2027, 1, 12, 18, 30, TZ), 10, TZ);
    const moved = computeReminderSendAt(zonedToUtc(2027, 1, 20, 18, 30, TZ), 10, TZ);
    expect(moved.getTime()).toBeGreaterThan(first.getTime());
    expect(moved.toISOString()).toBe("2027-01-19T05:00:00.000Z");
  });
});

describe("confirmationKind", () => {
  const start = zonedToUtc(2027, 1, 12, 18, 30, TZ);
  const reminderAt = zonedToUtc(2027, 1, 11, 10, 0, TZ);

  it("оставляет обычное подтверждение, если утреннее напоминание ещё впереди", () => {
    const now = zonedToUtc(2027, 1, 11, 8, 0, TZ);
    expect(confirmationKind(start, { status: "pending", sendAt: reminderAt }, now)).toBe("CONFIRMATION");
  });

  it("склеивает напоминание с подтверждением после утреннего окна", () => {
    const now = zonedToUtc(2027, 1, 11, 11, 0, TZ);
    expect(confirmationKind(start, { status: "skipped", sendAt: reminderAt }, now)).toBe("CONFIRMATION_TOMORROW");
  });

  it("не склеивает, если до старта больше 36 часов", () => {
    const now = zonedToUtc(2027, 1, 10, 12, 0, TZ);
    expect(confirmationKind(start, { status: "pending", sendAt: reminderAt }, now)).toBe("CONFIRMATION");
  });
});

describe("decideReminderUpdate", () => {
  const earlier = new Date("2027-01-11T05:00:00.000Z");
  const later = new Date("2027-01-19T05:00:00.000Z");
  const now = new Date("2027-01-05T00:00:00.000Z");

  it("не трогает уже отправленное, если новая дата не позже", () => {
    expect(decideReminderUpdate({ status: "sent", sendAt: later }, earlier, now).action).toBe("keep");
  });

  it("создаёт новое напоминание, если поток перенесли вперёд после отправки", () => {
    const decision = decideReminderUpdate({ status: "sent", sendAt: earlier }, later, now);
    expect(decision).toEqual({ action: "update", status: "pending" });
  });

  it("помечает пропущенным, если окно уже прошло", () => {
    const decision = decideReminderUpdate(null, earlier, new Date("2027-01-12T00:00:00.000Z"));
    expect(decision).toEqual({ action: "insert", status: "skipped" });
  });
});

describe("currentPrice", () => {
  it("берёт раннюю цену до даты окончания", () => {
    const price = currentPrice(
      { price: 1800000, earlyPrice: 1500000, earlyPriceUntil: new Date("2027-01-02T00:00:00.000Z") },
      new Date("2026-12-20T00:00:00.000Z"),
    );
    expect(price).toBe(1500000);
  });

  it("возвращает обычную цену после ранней", () => {
    const price = currentPrice(
      { price: 1800000, earlyPrice: 1500000, earlyPriceUntil: new Date("2026-12-01T00:00:00.000Z") },
      new Date("2026-12-20T00:00:00.000Z"),
    );
    expect(price).toBe(1800000);
  });
});

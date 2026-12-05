import type { CohortFormat, CohortStatus, CourseLanguage, EnrollmentSource, EnrollmentStatus, PaymentMethod } from "@/db/schema";
import { getZonedParts, startOfZonedDay } from "./time";

const sums = new Intl.NumberFormat("ru-RU");

export function formatMoney(amount: number) {
  return `${sums.format(amount)} сум`;
}

const months = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

export function formatDate(date: Date, timeZone: string) {
  const parts = getZonedParts(date, timeZone);
  return `${parts.day} ${months[parts.month - 1] ?? ""}`;
}

export function formatDateShort(date: Date, timeZone: string) {
  const p = getZonedParts(date, timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(p.day)}.${pad(p.month)}`;
}

export function formatTime(date: Date, timeZone: string) {
  const p = getZonedParts(date, timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

export function formatDateTime(date: Date, timeZone: string) {
  return `${formatDate(date, timeZone)}, ${formatTime(date, timeZone)}`;
}

/** «сегодня, 12 января» / «завтра, 12 января» / «12 января» */
export function formatRelativeDate(date: Date, now: Date, timeZone: string) {
  const target = startOfZonedDay(date, timeZone).getTime();
  const today = startOfZonedDay(now, timeZone).getTime();
  const tomorrow = startOfZonedDay(now, timeZone, 1).getTime();
  const pretty = formatDate(date, timeZone);
  if (target === today) return `сегодня, ${pretty}`;
  if (target === tomorrow) return `завтра, ${pretty}`;
  return pretty;
}

export function ticketNo(id: string) {
  return `А-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

export function daypart(date: Date, timeZone: string): "morning" | "evening" {
  return getZonedParts(date, timeZone).hour < 15 ? "morning" : "evening";
}

export const languageLabel: Record<CourseLanguage, string> = {
  ru: "русский",
  uz: "узбекский",
  en: "английский",
};

export const formatLabel: Record<CohortFormat, string> = {
  offline: "очно",
  online: "онлайн",
  hybrid: "смешанный",
};

export const cohortStatusLabel: Record<CohortStatus, string> = {
  draft: "черновик",
  open: "набор открыт",
  closed: "набор закрыт",
  running: "идёт",
  finished: "завершён",
  cancelled: "отменён",
};

export const enrollmentStatusLabel: Record<EnrollmentStatus, string> = {
  new: "новая",
  confirmed: "подтверждена",
  studying: "обучается",
  completed: "завершил",
  declined: "отказ",
  needs_contact: "требует связи",
};

export const sourceLabel: Record<EnrollmentSource, string> = {
  assistant_auto: "ассистент, сам",
  assistant_button: "кнопка «Записаться»",
  course_page: "страница курса",
  admin: "администратор",
  telegram: "бот",
};

export const paymentMethodLabel: Record<PaymentMethod, string> = {
  cash: "наличные",
  card: "карта",
  transfer: "перевод",
  payme: "Payme",
  click: "Click",
  uzum: "Uzum",
};

export function paymentState(paid: number, due: number): "unpaid" | "partial" | "paid" {
  if (paid <= 0) return "unpaid";
  if (paid >= due) return "paid";
  return "partial";
}

export const paymentStateLabel = {
  unpaid: "не оплачено",
  partial: "частично",
  paid: "оплачено",
} as const;

export function placeLine(input: {
  format: CohortFormat;
  address: string | null;
  room: string | null;
  onlineUrl: string | null;
}) {
  const room = input.room ? `ауд. ${input.room}` : "";
  const offline = [input.address, room].filter(Boolean).join(", ");
  if (input.format === "online") {
    return input.onlineUrl ? `Онлайн: ${input.onlineUrl}` : "Ссылку пришлём в этом чате";
  }
  if (input.format === "hybrid") {
    const link = input.onlineUrl ? `Онлайн: ${input.onlineUrl}` : "Ссылку на онлайн-часть пришлём отдельно";
    return [offline, link].filter(Boolean).join(". ");
  }
  return offline || "Адрес уточнит администратор";
}

export function seatsLabel(seatsLeft: number) {
  if (seatsLeft <= 0) return "мест нет";
  const n = seatsLeft % 10;
  const n100 = seatsLeft % 100;
  const word = n === 1 && n100 !== 11 ? "место" : n >= 2 && n <= 4 && (n100 < 12 || n100 > 14) ? "места" : "мест";
  return seatsLeft <= 4 ? `осталось ${seatsLeft} ${word}` : `${seatsLeft} ${word}`;
}

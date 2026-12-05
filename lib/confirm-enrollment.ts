import { eq } from "drizzle-orm";
import { db } from "@/db";
import { enrollments } from "@/db/schema";
import { writeAudit } from "./audit";
import { notifyStudentConfirmed, notifyStudentDeclined } from "./notify";
import { cancelPendingReminder } from "./reminders";

export async function confirmEnrollmentFromTelegram(enrollmentId: string) {
  const [prev] = await db.select().from(enrollments).where(eq(enrollments.id, enrollmentId)).limit(1);
  if (!prev) return { ok: false as const, error: "Запись не найдена" };
  if (prev.status === "declined") return { ok: false as const, error: "Запись отклонена" };
  if (prev.status !== "confirmed") {
    await db.update(enrollments).set({ status: "confirmed", updatedAt: new Date() }).where(eq(enrollments.id, enrollmentId));
    await writeAudit(db, { entity: "enrollment", entityId: enrollmentId, action: "confirm_telegram" });
  }
  const sent = await notifyStudentConfirmed(enrollmentId);
  if (!sent.ok) {
    return {
      ok: false as const,
      error: sent.error === "no_chat" ? "Слушатель ещё не открывал бота" : "Сообщение не отправилось",
    };
  }
  return { ok: true as const };
}

export async function declineEnrollmentFromTelegram(enrollmentId: string) {
  const [prev] = await db.select().from(enrollments).where(eq(enrollments.id, enrollmentId)).limit(1);
  if (!prev) return { ok: false as const, error: "Запись не найдена" };
  if (prev.status === "declined") return { ok: false as const, error: "Уже отклонена" };
  if (prev.status === "studying" || prev.status === "completed") {
    return { ok: false as const, error: "Группа уже идёт, статус меняется в журнале" };
  }
  await db.update(enrollments).set({ status: "declined", updatedAt: new Date() }).where(eq(enrollments.id, enrollmentId));
  await cancelPendingReminder(db, enrollmentId);
  await writeAudit(db, { entity: "enrollment", entityId: enrollmentId, action: "decline_telegram" });
  const sent = await notifyStudentDeclined(enrollmentId);
  if (!sent.ok) {
    return {
      ok: false as const,
      error: sent.error === "no_chat" ? "Отклонено. Слушатель ещё не открывал бота" : "Отклонено, сообщение не отправилось",
    };
  }
  return { ok: true as const };
}

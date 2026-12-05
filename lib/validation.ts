import { z } from "zod";

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, "Некорректный идентификатор");

export const enrollmentSourceSchema = z.enum(["assistant_auto", "assistant_button", "course_page", "admin"]);

export const enrollmentBodySchema = z.object({
  cohortId: uuid,
  fullName: z.string().trim().min(2, "Введите имя").max(80),
  phone: z.string().trim().min(7, "Введите телефон").max(24),
  comment: z.string().trim().max(500).optional().default(""),
  consent: z.boolean().refine((value) => value, "Нужно согласие на обработку данных"),
  source: enrollmentSourceSchema,
  hp: z.string().max(200).optional().default(""),
});

export const waitlistBodySchema = z.object({
  courseId: uuid,
  language: z.enum(["ru", "uz", "en"]),
  fullName: z.string().trim().min(2, "Введите имя").max(80),
  phone: z.string().trim().min(7, "Введите телефон").max(24),
  consent: z.boolean().refine((value) => value, "Нужно согласие на обработку данных"),
  hp: z.string().max(200).optional().default(""),
});

export function firstIssue(error: z.ZodError) {
  return error.issues[0]?.message ?? "Проверьте поля";
}

export function readPayload(raw: Record<string, unknown>) {
  return {
    ...raw,
    consent: raw.consent === true || raw.consent === "true" || raw.consent === "on",
    comment: typeof raw.comment === "string" ? raw.comment : "",
    hp: typeof raw.hp === "string" ? raw.hp : "",
  };
}

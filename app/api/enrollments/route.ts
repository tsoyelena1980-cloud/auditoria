import { EnrollError, createEnrollment } from "@/lib/enroll";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { telegramDeepLink } from "@/lib/telegram-api";
import { enrollmentBodySchema, firstIssue, readPayload } from "@/lib/validation";
import { ticketNo } from "@/lib/format";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const contentType = req.headers.get("content-type") || "";
  const wantsJson = contentType.includes("application/json");
  let raw: Record<string, unknown> = {};
  if (wantsJson) raw = (await req.json()) as Record<string, unknown>;
  else raw = Object.fromEntries((await req.formData()).entries());

  const fail = (status: number, message: string): Response => {
    if (!wantsJson) redirect(`/?error=${encodeURIComponent(message)}`);
    return Response.json({ error: message }, { status });
  };

  const parsed = enrollmentBodySchema.safeParse(readPayload(raw));
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  if (parsed.data.hp.trim()) return fail(400, "Не удалось отправить форму");
  const limit = rateLimit(`enroll:${clientIp(req)}`, 8, 60 * 60 * 1000);
  if (!limit.ok) return fail(429, "Слишком много заявок с этого адреса. Позвоните в центр.");

  try {
    const result = await createEnrollment(parsed.data);
    if (!wantsJson) redirect(`/enrollment/done?t=${result.enrollment.tgLinkToken}`);
    return Response.json({
      enrollmentId: result.enrollment.id,
      ticketNo: ticketNo(result.enrollment.id),
      telegramDeepLink: telegramDeepLink(result.enrollment.tgLinkToken),
      already: result.already,
    });
  } catch (error) {
    if (error instanceof EnrollError) return fail(error.code === "full" ? 409 : 400, error.message);
    console.error(error);
    return fail(500, "Не удалось сохранить заявку. Позвоните в центр.");
  }
}

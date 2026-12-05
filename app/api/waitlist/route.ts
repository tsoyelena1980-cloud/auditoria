import { EnrollError, joinWaitlist } from "@/lib/enroll";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { firstIssue, readPayload, waitlistBodySchema } from "@/lib/validation";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const contentType = req.headers.get("content-type") || "";
  const wantsJson = contentType.includes("application/json");
  const raw = wantsJson
    ? ((await req.json()) as Record<string, unknown>)
    : Object.fromEntries((await req.formData()).entries());
  const fail = (status: number, message: string): Response => {
    if (!wantsJson) redirect(`/?error=${encodeURIComponent(message)}`);
    return Response.json({ error: message }, { status });
  };
  const parsed = waitlistBodySchema.safeParse(readPayload(raw));
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  if (parsed.data.hp.trim()) return fail(400, "Не удалось отправить форму");
  if (!rateLimit(`wait:${clientIp(req)}`, 8, 60 * 60 * 1000).ok) return fail(429, "Слишком много заявок. Позвоните в центр.");
  try {
    const result = await joinWaitlist(parsed.data);
    if (!wantsJson) redirect("/?saved=1");
    return Response.json({ id: result.row.id, already: result.already });
  } catch (error) {
    if (error instanceof EnrollError) return fail(400, error.message);
    console.error(error);
    return fail(500, "Не удалось сохранить заявку.");
  }
}

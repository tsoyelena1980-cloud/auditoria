import { EnrollError, createEnrollment } from "@/lib/enroll";
import { readWebAppUser } from "@/lib/telegram-webapp";
import { getSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    initData?: string;
    cohortId?: string;
    fullName?: string;
    phone?: string;
    consent?: boolean;
  } | null;
  const user = readWebAppUser(body?.initData ?? "");
  if (!user) {
    return Response.json({ error: "Откройте запись кнопкой «Записаться» в боте." }, { status: 401 });
  }
  const adminChat = await getSetting("admin_telegram_chat_id");
  if (adminChat && adminChat === String(user.id)) {
    return Response.json({ error: "Эта форма только для слушателей." }, { status: 403 });
  }
  try {
    const created = await createEnrollment({
      cohortId: body?.cohortId ?? "",
      fullName: body?.fullName?.trim() || user.name,
      phone: body?.phone ?? "",
      consent: Boolean(body?.consent),
      source: "telegram",
      comment: "Заявка из мини-приложения",
      telegram: { chatId: String(user.id), username: user.username },
      holdConfirmation: true,
    });
    return Response.json({ ok: true, already: created.already });
  } catch (error) {
    if (error instanceof EnrollError) return Response.json({ error: error.message }, { status: 400 });
    throw error;
  }
}

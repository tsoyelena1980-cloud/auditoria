import { desc } from "drizzle-orm";
import { retryNotification, runReminders, saveTemplate } from "@/app/(admin)/admin/actions";
import { db } from "@/db";
import { notificationTemplates, notifications } from "@/db/schema";
import { requireUser } from "@/lib/guard";

export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requireUser();
  const rows = await db.select().from(notifications).orderBy(desc(notifications.sendAt)).limit(80);
  const templates = await db.select().from(notificationTemplates);
  return (
    <>
      <h1>Уведомления</h1>
      {user.role === "admin" ? <form action={runReminders}><button className="btn-navy" type="submit">Отправить сегодняшние напоминания сейчас</button></form> : null}
      <table className="sheet">
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{row.type}</td>
              <td>{row.status}</td>
              <td>{row.lastError}</td>
              <td>{row.status === "failed" ? <form action={retryNotification}><input type="hidden" name="id" value={row.id} /><button className="btn-line">Повторить</button></form> : null}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {user.role === "admin" ? templates.map((template) => (
        <form key={template.id} action={saveTemplate}>
          <h2>{template.type}</h2>
          <input type="hidden" name="id" value={template.id} />
          <textarea name="bodyMd" rows={6} defaultValue={template.bodyMd} />
          <label><input type="checkbox" name="isActive" defaultChecked={template.isActive} /> активно</label>
          <button className="btn-line" type="submit">Сохранить шаблон</button>
        </form>
      )) : null}
    </>
  );
}

import { bindAdminTelegram, createStaff, saveSettings, setAdminPassword } from "@/app/(admin)/admin/actions";
import { ADMIN_EMAIL } from "@/lib/admin-email";
import { requireAdmin } from "@/lib/guard";
import { getAssistantRules, getContacts, getSetting } from "@/lib/settings";
import { adminBindLink } from "@/lib/telegram-api";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ bind?: string; error?: string; saved?: string }> }) {
  await requireAdmin();
  const query = await searchParams;
  const [contacts, rules, hour, tz, token, chat] = await Promise.all([
    getContacts(),
    getAssistantRules(),
    getSetting("reminder_hour"),
    getSetting("timezone"),
    getSetting("admin_bind_token"),
    getSetting("admin_telegram_chat_id"),
  ]);
  const link = token ? adminBindLink(token) : null;
  return (
    <>
      <h1>Настройки</h1>
      {query.error ? <p className="flash error">{query.error}</p> : null}
      {query.saved ? <p className="flash">Сохранено</p> : null}
      <form action={saveSettings}>
        <label className="field">Телефон<input name="phone" defaultValue={contacts.phone} /></label>
        <label className="field">Телефон на сайте<input name="phoneDisplay" defaultValue={contacts.phoneDisplay} /></label>
        <label className="field">Telegram<input name="telegram" defaultValue={contacts.telegram} /></label>
        <label className="field">Адрес<input name="address" defaultValue={contacts.address} /></label>
        <label className="field">Часы<input name="hours" defaultValue={contacts.hours} /></label>
        <label className="field">Название<input name="legalName" defaultValue={contacts.legalName} /></label>
        <label className="field">Карта<input name="mapUrl" defaultValue={contacts.mapUrl} /></label>
        <label className="field">Часовой пояс<input name="timezone" defaultValue={tz || "Asia/Tashkent"} /></label>
        <label className="field">Час напоминания<input name="reminderHour" type="number" defaultValue={hour || "10"} /></label>
        <label className="field">Автооткрытие, мс<input name="delayMs" type="number" defaultValue={rules.delayMs} /></label>
        <label className="field">Прокрутка, %<input name="scrollPercent" type="number" defaultValue={rules.scrollPercent} /></label>
        <label className="field">Не открывать, дней<input name="dismissDays" type="number" defaultValue={rules.dismissDays} /></label>
        <label className="field"><span><input type="checkbox" name="exitIntent" defaultChecked={rules.exitIntent} /> Уход со страницы на десктопе</span></label>
        <button className="btn-navy" type="submit">Сохранить</button>
      </form>
      <h2>Telegram администратора</h2>
      <p>{chat ? `Привязан чат ${chat}` : "Чат не привязан"}</p>
      <form action={bindAdminTelegram}><button className="btn-line" type="submit">Привязать</button></form>
      {query.bind && link ? <p>Откройте ссылку и нажмите Start: <a href={link}>{link}</a></p> : null}
      <h2>Пароль администратора</h2>
      <p>{ADMIN_EMAIL}</p>
      <form action={setAdminPassword}>
        <input type="hidden" name="returnTo" value="settings" />
        <label className="field">Новый пароль<input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
        <label className="field">Повтор пароля<input name="passwordConfirm" type="password" autoComplete="new-password" minLength={8} required /></label>
        <button className="btn-line" type="submit">Установить пароль</button>
      </form>
      <h2>Сотрудник журнала</h2>
      <form action={createStaff}>
        <label className="field">Почта<input name="email" type="email" required /></label>
        <label className="field">Пароль<input name="password" type="password" minLength={8} required /></label>
        <label className="field">Роль<select name="role"><option value="manager">manager</option><option value="admin">admin</option></select></label>
        <button className="btn-line" type="submit">Создать</button>
      </form>
    </>
  );
}

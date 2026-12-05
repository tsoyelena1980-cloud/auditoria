import { getContacts } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Персональные данные" };

export default async function PrivacyPage() {
  const contacts = await getContacts();
  return (
    <article className="wrap section prose">
      <h1>Обработка персональных данных</h1>
      <p>Для записи на курс центр хранит имя и телефон. Электронную почту не собираем. Telegram-чат сохраняется только после того, как человек сам нажал Start в боте.</p>
      <p>Данные нужны, чтобы вести запись, напомнить о первом занятии и связаться по оплате. Доступ к журналу есть у сотрудников с логином.</p>
      <p>Вопросы по данным: {contacts.phoneDisplay}, {contacts.address}.</p>
    </article>
  );
}

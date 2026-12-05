import { getContacts } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Контакты" };

export default async function ContactsPage() {
  const contacts = await getContacts();
  return (
    <section className="wrap section">
      <p className="kicker">Контакты</p>
      <h1>Как нас найти</h1>
      <dl className="contact-grid">
        <div>
          <dt>Адрес</dt>
          <dd>{contacts.address}</dd>
        </div>
        <div>
          <dt>Часы</dt>
          <dd>{contacts.hours}</dd>
        </div>
        <div>
          <dt>Телефон</dt>
          <dd><a href={`tel:${contacts.phone}`}>{contacts.phoneDisplay}</a></dd>
        </div>
        <div>
          <dt>Написать</dt>
          <dd><a href={contacts.telegram}>Telegram</a></dd>
        </div>
      </dl>
      <p><a className="btn" href={contacts.mapUrl}>Открыть карту</a></p>
    </section>
  );
}

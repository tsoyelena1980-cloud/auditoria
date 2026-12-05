import type { CenterContacts } from "@/lib/settings";

export function Footer({ contacts }: { contacts: CenterContacts }) {
  return (
    <footer className="site-footer wrap">
      <div>
        <p className="kicker">Учебный центр</p>
        <p className="serif" style={{ fontSize: 28, margin: "8px 0" }}>
          Аудитория
        </p>
        <p>{contacts.address}</p>
        <p>{contacts.hours}</p>
        <p>
          <a href={`tel:${contacts.phone}`}>{contacts.phoneDisplay}</a>
        </p>
        <p>
          <a href={process.env.TELEGRAM_BOT_USERNAME ? `https://t.me/${process.env.TELEGRAM_BOT_USERNAME.replace(/^@/, "")}` : contacts.telegram}>
            Написать в Telegram
          </a>
        </p>
        <p>
          <a href={contacts.mapUrl}>Открыть карту</a>
        </p>
      </div>
      <div>
        <p>{contacts.legalName}</p>
        <p>
          <a href="/privacy">Политика обработки персональных данных</a>
        </p>
        <p>
          <a href="/admin/login">Вход администратора</a>
        </p>
        <p>Реквизиты для договора — на первом занятии и по телефону.</p>
      </div>
    </footer>
  );
}

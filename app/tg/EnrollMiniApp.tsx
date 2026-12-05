"use client";

import { useEffect, useState } from "react";
import { Mark } from "@/components/site/Mark";

export type MiniCohort = {
  id: string;
  courseTitle: string;
  when: string;
  price: string;
  seats: string;
  color: string;
  full: boolean;
};

type WebApp = {
  initData: string;
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
};

declare global {
  interface Window {
    Telegram?: { WebApp: WebApp };
  }
}

export function EnrollMiniApp({ cohorts, phone }: { cohorts: MiniCohort[]; phone: string }) {
  const [cohortId, setCohortId] = useState(cohorts.find((item) => !item.full)?.id ?? "");
  const [fullName, setFullName] = useState("");
  const [phoneValue, setPhoneValue] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState<"new" | "already" | null>(null);
  const [inside, setInside] = useState(false);

  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-web-app.js";
    script.async = true;
    script.onload = () => {
      const app = window.Telegram?.WebApp;
      if (!app) return;
      app.ready();
      app.expand();
      app.setHeaderColor?.("#E8EEF0");
      app.setBackgroundColor?.("#E8EEF0");
      setInside(Boolean(app.initData));
    };
    document.head.appendChild(script);
    return () => {
      script.remove();
    };
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const initData = window.Telegram?.WebApp?.initData ?? "";
    if (!initData) {
      setError("Откройте запись кнопкой «Записаться» в боте.");
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/telegram/enroll", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ initData, cohortId, fullName, phone: phoneValue, consent }),
      });
      const data = (await response.json()) as { error?: string; already?: boolean };
      if (!response.ok) {
        setError(data.error || "Не удалось записать");
        return;
      }
      setDone(data.already ? "already" : "new");
    } catch {
      setError("Нет связи с сайтом. Попробуйте ещё раз.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="tg-app">
      <header className="tg-bar">
        <Mark />
        <span>Аудитория</span>
      </header>
      <section className="wrap tg-body">
        {done ? (
          <>
            <p className="kicker">Заявка</p>
            <h1>{done === "already" ? "Заявка уже есть" : "Передали администратору"}</h1>
            <p>
              {done === "already"
                ? "Администратору отправили её ещё раз. Подтверждение придёт в этот чат."
                : "Когда запись подтвердят, сообщение придёт в этот чат."}
            </p>
          </>
        ) : (
          <>
            <p className="kicker">Запись</p>
            <h1>Выберите группу</h1>
            <p>{`Имя и телефон. Других данных не спрашиваем. Вопросы по телефону ${phone}.`}</p>
            {!inside ? <p className="flash">Кнопка сработает внутри Telegram, из бота «Аудитория».</p> : null}
            {error ? <p className="flash error">{error}</p> : null}
            <form onSubmit={submit}>
              <div className="tg-groups">
                {cohorts.map((cohort) => (
                  <button
                    key={cohort.id}
                    type="button"
                    className={cohortId === cohort.id ? "choice is-on" : "choice"}
                    style={{ ["--spine" as string]: cohort.color }}
                    disabled={cohort.full}
                    onClick={() => setCohortId(cohort.id)}
                  >
                    <strong>{cohort.courseTitle}</strong>
                    <span>{cohort.when}</span>
                    <span>{cohort.price}</span>
                    <span>{cohort.seats}</span>
                  </button>
                ))}
              </div>
              {!cohorts.length ? <p>Открытых групп сейчас нет.</p> : null}
              <label className="field">
                Имя и фамилия
                <input value={fullName} required minLength={2} onChange={(event) => setFullName(event.target.value)} />
              </label>
              <label className="field">
                Телефон
                <input value={phoneValue} required inputMode="tel" placeholder="+998 90 123 45 67" onChange={(event) => setPhoneValue(event.target.value)} />
              </label>
              <label className="field">
                <span>
                  <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /> Согласен на обработку имени и телефона для записи и напоминания
                </span>
              </label>
              <button className="btn" type="submit" disabled={pending || !cohortId}>
                {pending ? "Отправляем" : "Записаться"}
              </button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}

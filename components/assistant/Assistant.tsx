"use client";

import { useEffect, useMemo, useState } from "react";
import { formatDate, formatMoney, formatTime, languageLabel, placeLine, seatsLabel, ticketNo } from "@/lib/format";
import { formatPhoneInput } from "@/lib/phone";
import type { PublicCohort } from "@/lib/public-data";
import type { AssistantRules } from "@/lib/settings";

type CourseCard = {
  id: string;
  slug: string;
  title: string;
  outcome: string;
  colorCode: string;
  audience: string;
};

type Step = "course" | "cohort" | "contacts" | "confirm" | "success" | "waitlist" | "waitlist_done";
type Source = "assistant_auto" | "assistant_button" | "course_page";

type Ticket = {
  ticketNo: string;
  telegramDeepLink: string | null;
  course: string;
  when: string;
  place: string;
  price: string;
};

const empty = {
  open: false,
  step: "course" as Step,
  courseId: null as string | null,
  cohortId: null as string | null,
  fullName: "",
  phone: "+998",
  comment: "",
  consent: false,
  source: "assistant_button" as Source,
  error: "",
  pending: false,
  language: "ru" as "ru" | "uz" | "en",
  ticket: null as Ticket | null,
};

function track(event: string) {
  const body = JSON.stringify({ event });
  if (navigator.sendBeacon) {
    navigator.sendBeacon("/api/analytics", new Blob([body], { type: "application/json" }));
    return;
  }
  fetch("/api/analytics", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => undefined);
}

export function Assistant({
  courses,
  cohorts,
  rules,
  timeZone,
}: {
  courses: CourseCard[];
  cohorts: PublicCohort[];
  rules: AssistantRules;
  timeZone: string;
}) {
  const [state, setState] = useState(empty);
  const course = courses.find((item) => item.id === state.courseId) ?? null;
  const courseCohorts = useMemo(
    () => cohorts.filter((item) => item.courseId === state.courseId),
    [cohorts, state.courseId],
  );
  const cohort = cohorts.find((item) => item.id === state.cohortId) ?? null;

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<{ courseId?: string; cohortId?: string; source?: Source }>).detail ?? {};
      const picked = cohorts.find((item) => item.id === detail.cohortId);
      setState((current) => ({
        ...current,
        open: true,
        error: "",
        source: detail.source ?? "assistant_button",
        courseId: picked?.courseId ?? detail.courseId ?? current.courseId,
        cohortId: picked?.id ?? null,
        step: picked ? "contacts" : detail.courseId ? "cohort" : "course",
      }));
      track("assistant_open");
    };
    window.addEventListener("assistant:open", onOpen);
    return () => window.removeEventListener("assistant:open", onOpen);
  }, [cohorts]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cohortId = params.get("zapis");
    if (cohortId) {
      window.dispatchEvent(new CustomEvent("assistant:open", { detail: { cohortId, source: "course_page" } }));
      return;
    }
    if (sessionStorage.getItem("auditoria.auto") === "1") return;
    if (Number(localStorage.getItem("auditoria.dismissUntil") || 0) > Date.now()) return;
    let opened = false;
    const open = () => {
      if (opened) return;
      opened = true;
      sessionStorage.setItem("auditoria.auto", "1");
      setState((current) => (current.open ? current : { ...current, open: true, source: "assistant_auto", step: "course" }));
      track("assistant_open");
    };
    const timer = window.setTimeout(open, rules.delayMs);
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max > 0 && window.scrollY / max >= rules.scrollPercent / 100) open();
    };
    const onOut = (event: MouseEvent) => {
      if (!rules.exitIntent || window.matchMedia("(max-width: 768px)").matches) return;
      if (event.clientY <= 8) open();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("mouseout", onOut);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("mouseout", onOut);
    };
  }, [rules.delayMs, rules.dismissDays, rules.exitIntent, rules.scrollPercent]);

  function close() {
    localStorage.setItem("auditoria.dismissUntil", String(Date.now() + rules.dismissDays * 86400000));
    sessionStorage.setItem("auditoria.auto", "1");
    setState((current) => ({ ...current, open: false }));
    track("close");
  }

  async function submit() {
    if (!cohort) return;
    setState((current) => ({ ...current, pending: true, error: "" }));
    const response = await fetch("/api/enrollments", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        cohortId: cohort.id,
        fullName: state.fullName,
        phone: state.phone,
        comment: state.comment,
        consent: state.consent,
        source: state.source,
        hp: (document.getElementById("hp-field") as HTMLInputElement | null)?.value ?? "",
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setState((current) => ({
        ...current,
        pending: false,
        error: data.error || "Не удалось записать",
        step: response.status === 409 ? "waitlist" : current.step,
      }));
      return;
    }
    const start = new Date(cohort.startAt);
    setState((current) => ({
      ...current,
      pending: false,
      step: "success",
      ticket: {
        ticketNo: data.ticketNo || ticketNo(data.enrollmentId),
        telegramDeepLink: data.telegramDeepLink,
        course: cohort.courseTitle,
        when: `${formatDate(start, timeZone)}, ${formatTime(start, timeZone)}`,
        place: placeLine(cohort),
        price: formatMoney(cohort.currentPrice),
      },
    }));
    track("submit_success");
  }

  async function submitWaitlist() {
    if (!course) return;
    setState((current) => ({ ...current, pending: true, error: "" }));
    const response = await fetch("/api/waitlist", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        courseId: course.id,
        language: state.language,
        fullName: state.fullName,
        phone: state.phone,
        consent: state.consent,
        hp: "",
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setState((current) => ({ ...current, pending: false, error: data.error || "Не удалось сохранить заявку" }));
      return;
    }
    setState((current) => ({ ...current, pending: false, step: "waitlist_done" }));
  }

  if (!state.open) return null;
  return (
    <>
      <button className="assistant-backdrop" type="button" aria-label="Закрыть запись" onClick={close} />
      <aside className="assistant" role="dialog" aria-modal="true" aria-labelledby="assistant-title">
        <header>
          <div>
            <p className="kicker">1. Направление · 2. Группа · 3. Контакты</p>
            <h2 id="assistant-title" style={{ margin: "4px 0 0", fontSize: 28 }}>
              Запись на курс
            </h2>
          </div>
          <button className="btn-line" type="button" onClick={close}>
            Закрыть
          </button>
        </header>
        <div className="body">
          {state.error ? <p className="flash error">{state.error}</p> : null}
          {state.step === "course" ? (
            courses.map((item) => (
              <button
                key={item.id}
                className="choice spine"
                style={{ ["--spine" as string]: item.colorCode }}
                type="button"
                onClick={() => setState((current) => ({ ...current, courseId: item.id, step: "cohort", error: "" }))}
              >
                <strong>{item.title}</strong>
                <div>{item.outcome}</div>
              </button>
            ))
          ) : null}
          {state.step === "cohort" ? (
            <>
              {courseCohorts.length ? (
                courseCohorts.map((item) => {
                  const start = new Date(item.startAt);
                  return (
                    <button
                      key={item.id}
                      className="choice"
                      type="button"
                      onClick={() =>
                        setState((current) => ({
                          ...current,
                          cohortId: item.id,
                          step: item.seatsLeft > 0 ? "contacts" : "waitlist",
                          error: "",
                        }))
                      }
                    >
                      <strong>
                        {formatDate(start, timeZone)} · {formatTime(start, timeZone)}
                      </strong>
                      <div>
                        {languageLabel[item.language]} · {formatMoney(item.currentPrice)} · {seatsLabel(item.seatsLeft)}
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="step">
                  <p>Сейчас нет открытой группы. Можно оставить заявку на следующий набор.</p>
                  <button className="btn" type="button" onClick={() => setState((current) => ({ ...current, step: "waitlist" }))}>
                    Сообщить о новом наборе
                  </button>
                </div>
              )}
            </>
          ) : null}
          {state.step === "contacts" || state.step === "confirm" ? (
            <form
              className="step"
              onSubmit={(event) => {
                event.preventDefault();
                if (state.step === "contacts") {
                  setState((current) => ({ ...current, step: "confirm" }));
                  return;
                }
                void submit();
              }}
            >
              {state.step === "contacts" ? (
                <>
                  <label className="field">
                    Имя
                    <input value={state.fullName} required minLength={2} onChange={(event) => setState((current) => ({ ...current, fullName: event.target.value }))} />
                  </label>
                  <label className="field">
                    Телефон
                    <input
                      value={state.phone}
                      inputMode="tel"
                      required
                      onChange={(event) => setState((current) => ({ ...current, phone: formatPhoneInput(event.target.value) }))}
                    />
                  </label>
                  <label className="field">
                    Комментарий
                    <textarea value={state.comment} maxLength={500} onChange={(event) => setState((current) => ({ ...current, comment: event.target.value }))} />
                  </label>
                  <label className="hp" aria-hidden="true">
                    Сайт
                    <input id="hp-field" tabIndex={-1} autoComplete="off" />
                  </label>
                  <label className="field">
                    <span>
                      <input type="checkbox" checked={state.consent} onChange={(event) => setState((current) => ({ ...current, consent: event.target.checked }))} /> Согласен на обработку имени и телефона для записи и напоминания
                    </span>
                  </label>
                  <button className="btn" type="submit">
                    Проверить запись
                  </button>
                </>
              ) : (
                <>
                  <p>
                    {course?.title}. {cohort ? `${formatDate(new Date(cohort.startAt), timeZone)}, ${formatTime(new Date(cohort.startAt), timeZone)}` : ""}
                  </p>
                  <p>
                    {state.fullName}, {state.phone}
                  </p>
                  <button className="btn" type="submit" disabled={state.pending}>
                    {cohort ? `Записаться на поток ${formatDate(new Date(cohort.startAt), timeZone)}` : "Записаться"}
                  </button>
                </>
              )}
            </form>
          ) : null}
          {state.step === "waitlist" ? (
            <form
              className="step"
              onSubmit={(event) => {
                event.preventDefault();
                void submitWaitlist();
              }}
            >
              <label className="field">
                Язык обучения
                <select value={state.language} onChange={(event) => setState((current) => ({ ...current, language: event.target.value as "ru" | "uz" | "en" }))}>
                  <option value="ru">русский</option>
                  <option value="uz">узбекский</option>
                  <option value="en">английский</option>
                </select>
              </label>
              <label className="field">
                Имя
                <input required minLength={2} value={state.fullName} onChange={(event) => setState((current) => ({ ...current, fullName: event.target.value }))} />
              </label>
              <label className="field">
                Телефон
                <input required value={state.phone} onChange={(event) => setState((current) => ({ ...current, phone: formatPhoneInput(event.target.value) }))} />
              </label>
              <label className="field">
                <span>
                  <input type="checkbox" checked={state.consent} onChange={(event) => setState((current) => ({ ...current, consent: event.target.checked }))} /> Согласен на обработку имени и телефона
                </span>
              </label>
              <button className="btn" type="submit" disabled={state.pending}>
                Сообщить о новом наборе
              </button>
            </form>
          ) : null}
          {state.step === "waitlist_done" ? <p className="step">Заявку записали. Когда откроется набор на этом языке, администратор позвонит.</p> : null}
          {state.step === "success" && state.ticket ? (
            <div className="step">
              <article className="ticket">
                <header>
                  <span>Талон</span>
                  <strong className="mono">{state.ticket.ticketNo}</strong>
                </header>
                <dl>
                  <dt>Курс</dt>
                  <dd>{state.ticket.course}</dd>
                  <dt>Старт</dt>
                  <dd>{state.ticket.when}</dd>
                  <dt>Место</dt>
                  <dd>{state.ticket.place}</dd>
                  <dt>К оплате</dt>
                  <dd>{state.ticket.price}</dd>
                </dl>
              </article>
              {state.ticket.telegramDeepLink ? (
                <p>
                  <a className="btn" href={state.ticket.telegramDeepLink}>
                    Получить напоминание в Telegram
                  </a>
                </p>
              ) : (
                <p>Напоминание в Telegram подключим, когда будет указан бот. Заявка уже у администратора.</p>
              )}
            </div>
          ) : null}
        </div>
      </aside>
    </>
  );
}

import { existsSync } from "node:fs";
import path from "node:path";
import { HeroMedia } from "@/components/site/HeroMedia";
import { ScheduleTable } from "@/components/site/ScheduleTable";
import { faqs, methodFacts } from "@/lib/content";
import { formatDate, formatMoney, formatRelativeDate, formatTime, seatsLabel } from "@/lib/format";
import { getOpenCohorts, getPublicTeachers, getPublishedCourses, getShell } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [courses, cohorts, teachers, shell] = await Promise.all([
    getPublishedCourses(),
    getOpenCohorts("", ""),
    getPublicTeachers(),
    getShell(),
  ]);
  const nearest = [...cohorts].sort((a, b) => +new Date(a.startAt) - +new Date(b.startAt) || b.seatsLeft - a.seatsLeft).find((item) => item.seatsLeft > 0) ?? cohorts[0];
  const poster = existsSync(path.join(process.cwd(), "public/media/hero-poster.jpg")) ? "/media/hero-poster.jpg" : "";
  return (
    <>
      <section className="hero">
        {poster ? <HeroMedia poster={poster} /> : null}
        <div className="hero-shade" />
        <div className="wrap hero-copy">
          <div className="hero-panel">
            <p className="kicker">Учебный центр</p>
            <h1>Аудитория</h1>
            <p>Финансы, английский, математика и основы ИИ для взрослых. Небольшие группы, занятия вечером и по выходным.</p>
            <a className="btn" href="#soon">Смотреть наборы</a>
          </div>
          {nearest ? (
            <aside className="plaque">
              <p className="kicker">Ближайший набор</p>
              <strong>{nearest.courseTitle}</strong>
              <p className="plaque-meta">
                {formatRelativeDate(new Date(nearest.startAt), new Date(), shell.timeZone)}, {formatTime(new Date(nearest.startAt), shell.timeZone)}
              </p>
              <p className="seats">{seatsLabel(nearest.seatsLeft)}</p>
            </aside>
          ) : null}
        </div>
      </section>
      <section className="wrap pull" aria-labelledby="soon">
        <h2 id="soon" className="kicker" style={{ padding: "12px 12px 0" }}>Ближайшие наборы</h2>
        <ScheduleTable cohorts={cohorts.slice(0, 6)} timeZone={shell.timeZone} />
      </section>
      <section className="section wrap" id="courses">
        <p className="kicker">Направления</p>
        <h2>Четыре курса</h2>
        {courses.map((course) => {
          const next = cohorts.find((item) => item.courseId === course.id);
          return (
            <article key={course.id} className="course-block">
              <div style={{ background: course.colorCode }} />
              <div>
                <p className="kicker">{course.title}</p>
                <h3><a href={`/courses/${course.slug}`}>{course.outcome}</a></h3>
                <p>{course.shortDescription}</p>
                <p>{course.audience}</p>
                <div className="meta-row">
                  {next ? <span>Ближайший старт {formatDate(new Date(next.startAt), shell.timeZone)}</span> : <span>Набор откроется позже</span>}
                  {next ? <span>{formatMoney(next.currentPrice)}</span> : null}
                </div>
              </div>
            </article>
          );
        })}
      </section>
      <section className="section wrap" id="method">
        <p className="kicker">Как проходит обучение</p>
        <h2>Группа, часы, задание</h2>
        <div className="facts">
          {methodFacts.map((fact) => (
            <div key={fact.label}>
              <b>{fact.value}</b>
              {fact.label}
            </div>
          ))}
        </div>
      </section>
      <section className="section wrap" id="teachers">
        <p className="kicker">Преподаватели</p>
        <h2>Кто ведёт</h2>
        <div className="teachers">
          {teachers.map((teacher) => (
            <article key={teacher.id} className="teacher">
              {teacher.photo && existsSync(path.join(process.cwd(), "public", teacher.photo.replace(/^\/+/, ""))) ? (
                <img src={teacher.photo} alt="" />
              ) : (
                <div className="monogram">{teacher.fullName.split(" ").slice(0, 2).map((part) => part[0]).join("")}</div>
              )}
              <div>
                <strong>{teacher.fullName}</strong>
                <p>{teacher.bio}</p>
                <p className="kicker">{teacher.courses.map((item) => item.title).join(", ") || "курс назначается"}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
      <section className="section wrap" id="prices">
        <p className="kicker">Цены</p>
        <h2>Стоимость потоков</h2>
        <p>Ранняя цена действует до даты, указанной у потока. В сумму входят занятия и проверка домашних заданий. Оплата — наличными, картой или переводом, отмечает администратор. Полный список групп — в <a href="/schedule">расписании</a>.</p>
      </section>
      <section className="section wrap" id="how">
        <p className="kicker">Как записаться</p>
        <h2>Три шага</h2>
        <div className="steps">
          <article><b>01</b><h3>Выбрать группу</h3><p>Дата, время, язык, цена и свободные места — в таблице.</p></article>
          <article><b>02</b><h3>Оставить имя и телефон</h3><p>Других контактов не спрашиваем.</p></article>
          <article><b>03</b><h3>Подключить Telegram</h3><p>Накануне старта пришлём напоминание с адресом и временем.</p></article>
        </div>
      </section>
      <section className="section wrap" id="faq">
        <p className="kicker">Вопросы</p>
        <h2>Коротко</h2>
        {faqs.map((item) => (
          <details key={item.q} className="faq">
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </section>
    </>
  );
}

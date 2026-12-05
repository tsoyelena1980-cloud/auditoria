import { ScheduleTable } from "@/components/site/ScheduleTable";
import { daypart } from "@/lib/format";
import { getOpenCohorts, getPublishedCourses, getShell } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ course?: string; lang?: string; format?: string; day?: string }>;
}) {
  const query = await searchParams;
  const [courses, cohorts, shell] = await Promise.all([
    getPublishedCourses(),
    getOpenCohorts(query.course || "", query.lang || ""),
    getShell(),
  ]);
  const filtered = cohorts.filter((cohort) => {
    if (query.format && cohort.format !== query.format) return false;
    if (query.day === "morning" || query.day === "evening") return daypart(new Date(cohort.startAt), shell.timeZone) === query.day;
    return true;
  });
  const href = (patch: Record<string, string>) => {
    const params = new URLSearchParams();
    const next = { course: query.course || "", lang: query.lang || "", format: query.format || "", day: query.day || "", ...patch };
    for (const [key, value] of Object.entries(next)) if (value) params.set(key, value);
    const text = params.toString();
    return text ? `/schedule?${text}` : "/schedule";
  };
  return (
    <section className="wrap section">
      <p className="kicker">Расписание</p>
      <h1>Открытые группы</h1>
      <div className="filters">
        <a className={!query.course && !query.lang && !query.format && !query.day ? "btn-line is-on" : "btn-line"} href="/schedule">Все</a>
        {courses.map((course) => (
          <a key={course.id} className={query.course === course.slug ? "btn-line is-on" : "btn-line"} href={href({ course: course.slug })}>{course.title}</a>
        ))}
        <a className={query.lang === "ru" ? "btn-line is-on" : "btn-line"} href={href({ lang: "ru" })}>Русский</a>
        <a className={query.lang === "uz" ? "btn-line is-on" : "btn-line"} href={href({ lang: "uz" })}>Узбекский</a>
        <a className={query.lang === "en" ? "btn-line is-on" : "btn-line"} href={href({ lang: "en" })}>Английский</a>
        <a className={query.format === "offline" ? "btn-line is-on" : "btn-line"} href={href({ format: "offline" })}>Очно</a>
        <a className={query.format === "online" ? "btn-line is-on" : "btn-line"} href={href({ format: "online" })}>Онлайн</a>
        <a className={query.day === "morning" ? "btn-line is-on" : "btn-line"} href={href({ day: "morning" })}>Утро, до 15:00</a>
        <a className={query.day === "evening" ? "btn-line is-on" : "btn-line"} href={href({ day: "evening" })}>Вечер, после 15:00</a>
      </div>
      <ScheduleTable cohorts={filtered} timeZone={shell.timeZone} />
    </section>
  );
}

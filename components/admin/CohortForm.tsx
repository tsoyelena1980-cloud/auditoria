import { asc } from "drizzle-orm";
import { duplicateCohort, saveCohort } from "@/app/(admin)/admin/actions";
import { db } from "@/db";
import { courses, teachers, type Cohort } from "@/db/schema";
import { cohortStatusLabel } from "@/lib/format";
import { getClock } from "@/lib/settings";
import { toDatetimeLocalValue } from "@/lib/time";

export async function CohortForm({ cohort }: { cohort?: Cohort }) {
  const [courseRows, teacherRows, clock] = await Promise.all([
    db.select().from(courses).orderBy(asc(courses.sortOrder)),
    db.select().from(teachers).orderBy(asc(teachers.fullName)),
    getClock(),
  ]);
  return (
    <>
      <form action={saveCohort}>
        {cohort ? <input type="hidden" name="id" value={cohort.id} /> : null}
        <label className="field">Направление<select name="courseId" defaultValue={cohort?.courseId}>{courseRows.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
        <label className="field">Преподаватель<select name="teacherId" defaultValue={cohort?.teacherId ?? ""}><option value="">не назначен</option>{teacherRows.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName}</option>)}</select></label>
        <label className="field">Название<input name="title" defaultValue={cohort?.title ?? ""} /></label>
        <label className="field">Старт<input type="datetime-local" name="startAt" required defaultValue={cohort ? toDatetimeLocalValue(cohort.startAt, clock.tz) : ""} /></label>
        <label className="field">Недель<input name="durationWeeks" type="number" defaultValue={cohort?.durationWeeks ?? ""} /></label>
        <label className="field">Занятий<input name="lessonsCount" type="number" defaultValue={cohort?.lessonsCount ?? ""} /></label>
        <label className="field">Минут занятие<input name="lessonDurationMin" type="number" defaultValue={cohort?.lessonDurationMin ?? 90} /></label>
        <label className="field">Расписание<input name="scheduleText" defaultValue={cohort?.scheduleText ?? ""} /></label>
        <label className="field">Язык<select name="language" defaultValue={cohort?.language ?? "ru"}><option value="ru">русский</option><option value="uz">узбекский</option><option value="en">английский</option></select></label>
        <label className="field">Формат<select name="format" defaultValue={cohort?.format ?? "offline"}><option value="offline">очно</option><option value="online">онлайн</option><option value="hybrid">смешанный</option></select></label>
        <label className="field">Адрес<input name="address" defaultValue={cohort?.address ?? ""} /></label>
        <label className="field">Аудитория<input name="room" defaultValue={cohort?.room ?? ""} /></label>
        <label className="field">Ссылка<input name="onlineUrl" defaultValue={cohort?.onlineUrl ?? ""} /></label>
        <label className="field">Мест<input name="capacity" type="number" required defaultValue={cohort?.capacity ?? 12} /></label>
        <label className="field">Цена, сум<input name="price" type="number" required defaultValue={cohort?.price ?? ""} /></label>
        <label className="field">Ранняя цена<input name="earlyPrice" type="number" defaultValue={cohort?.earlyPrice ?? ""} /></label>
        <label className="field">Ранняя цена до<input type="datetime-local" name="earlyPriceUntil" defaultValue={cohort?.earlyPriceUntil ? toDatetimeLocalValue(cohort.earlyPriceUntil, clock.tz) : ""} /></label>
        <label className="field">Статус<select name="status" defaultValue={cohort?.status ?? "draft"}>{Object.entries(cohortStatusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <button className="btn-navy" type="submit">Сохранить</button>
      </form>
      {cohort ? <form action={duplicateCohort}><input type="hidden" name="id" value={cohort.id} /><button className="btn-line" type="submit">Повторить набор</button></form> : null}
    </>
  );
}

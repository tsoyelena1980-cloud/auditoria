import { asc, eq } from "drizzle-orm";
import { saveEnrollment } from "@/app/(admin)/admin/actions";
import { db } from "@/db";
import { cohorts, courses } from "@/db/schema";
import { enrollmentStatusLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Page() {
  const rows = await db.select().from(cohorts).innerJoin(courses, eq(courses.id, cohorts.courseId)).orderBy(asc(cohorts.startAt));
  return (
    <>
      <h1>Новая запись</h1>
      <form action={saveEnrollment}>
        <label className="field">Поток<select name="cohortId">{rows.map((row) => <option key={row.cohorts.id} value={row.cohorts.id}>{row.courses.title} · {row.cohorts.title}</option>)}</select></label>
        <label className="field">Имя<input name="fullName" required /></label>
        <label className="field">Телефон<input name="phone" required defaultValue="+998" /></label>
        <label className="field">Заметка<textarea name="adminNote" /></label>
        <label className="field">Статус<select name="status">{Object.entries(enrollmentStatusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="field"><span><input type="checkbox" name="consent" required /> Согласие получено</span></label>
        <button className="btn-navy" type="submit">Записать</button>
      </form>
    </>
  );
}

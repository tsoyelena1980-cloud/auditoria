import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { cohorts, courses } from "@/db/schema";
import { cohortStatusLabel } from "@/lib/format";
import { getClock } from "@/lib/settings";
import { toDatetimeLocalValue } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function CohortsPage() {
  const rows = await db.select().from(cohorts).innerJoin(courses, eq(courses.id, cohorts.courseId)).orderBy(asc(cohorts.startAt));
  const clock = await getClock();
  return (
    <>
      <h1>Потоки</h1>
      <p><a className="btn-navy" href="/admin/cohorts/new">Новый поток</a></p>
      <table className="sheet">
        <tbody>
          {rows.map((row) => (
            <tr key={row.cohorts.id}>
              <td>{row.courses.title}</td>
              <td>{row.cohorts.title}</td>
              <td>{toDatetimeLocalValue(row.cohorts.startAt, clock.tz).replace("T", " ")}</td>
              <td>{cohortStatusLabel[row.cohorts.status]}</td>
              <td><a href={`/admin/cohorts/${row.cohorts.id}`}>Править</a></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

import { asc } from "drizzle-orm";
import { db } from "@/db";
import { courses } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function CoursesPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const query = await searchParams;
  const rows = await db.select().from(courses).orderBy(asc(courses.sortOrder));
  return (
    <>
      <h1>Направления</h1>
      {query.error ? <p className="flash error">{query.error}</p> : null}
      {query.saved ? <p className="flash">Сохранено</p> : null}
      <p><a className="btn-navy" href="/admin/courses/new">Новое направление</a></p>
      <table className="sheet">
        <tbody>
          {rows.map((course) => (
            <tr key={course.id}>
              <td style={{ boxShadow: `inset 4px 0 0 ${course.colorCode}` }}>{course.title}</td>
              <td>{course.isPublished ? "на сайте" : "скрыто"}</td>
              <td><a href={`/admin/courses/${course.id}`}>Править</a></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

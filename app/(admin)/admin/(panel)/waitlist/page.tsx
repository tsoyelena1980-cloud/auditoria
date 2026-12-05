import { desc, eq } from "drizzle-orm";
import { markWaitlist } from "@/app/(admin)/admin/actions";
import { db } from "@/db";
import { courses, waitlist } from "@/db/schema";
import { languageLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Page() {
  const rows = await db.select().from(waitlist).innerJoin(courses, eq(courses.id, waitlist.courseId)).orderBy(desc(waitlist.createdAt));
  return (
    <>
      <h1>Лист ожидания</h1>
      <table className="sheet">
        <tbody>
          {rows.map((row) => (
            <tr key={row.waitlist.id}>
              <td>{row.waitlist.fullName}</td>
              <td>{row.waitlist.phone}</td>
              <td>{row.courses.title}</td>
              <td>{languageLabel[row.waitlist.language]}</td>
              <td>{row.waitlist.notifiedAt ? "сообщили" : <form action={markWaitlist}><input type="hidden" name="id" value={row.waitlist.id} /><button className="btn-line" type="submit">Отметить</button></form>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

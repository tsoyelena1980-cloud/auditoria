import { asc } from "drizzle-orm";
import { db } from "@/db";
import { teachers } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function TeachersPage() {
  const rows = await db.select().from(teachers).orderBy(asc(teachers.fullName));
  return (
    <>
      <h1>Преподаватели</h1>
      <p><a className="btn-navy" href="/admin/teachers/new">Новый</a></p>
      <ul>{rows.map((teacher) => <li key={teacher.id}><a href={`/admin/teachers/${teacher.id}`}>{teacher.fullName}</a></li>)}</ul>
    </>
  );
}

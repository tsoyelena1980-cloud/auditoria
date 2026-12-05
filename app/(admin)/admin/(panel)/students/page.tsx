import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { enrollments, students } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q?.trim() ?? "";
  const rows = await db.select().from(students).orderBy(asc(students.fullName)).limit(200);
  const filtered = q ? rows.filter((row) => row.fullName.toLowerCase().includes(q.toLowerCase()) || row.phone.includes(q)) : rows;
  return (
    <>
      <h1>Слушатели</h1>
      <form className="filters"><input name="q" defaultValue={q} placeholder="Имя или телефон" /><button className="btn-line">Найти</button></form>
      <ul>{filtered.map((student) => <li key={student.id}><a href={`/admin/students/${student.id}`}>{student.fullName}</a> · {student.phone}</li>)}</ul>
    </>
  );
}

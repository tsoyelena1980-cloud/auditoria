import { desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { saveStudent } from "@/app/(admin)/admin/actions";
import { db } from "@/db";
import { cohorts, courses, enrollments, payments, students } from "@/db/schema";
import { formatMoney, ticketNo } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [student] = await db.select().from(students).where(eq(students.id, id)).limit(1);
  if (!student) notFound();
  const rows = await db.select().from(enrollments).innerJoin(cohorts, eq(cohorts.id, enrollments.cohortId)).innerJoin(courses, eq(courses.id, cohorts.courseId)).where(eq(enrollments.studentId, id)).orderBy(desc(enrollments.createdAt));
  const pays = rows.length
    ? await db.select().from(payments).where(eq(payments.enrollmentId, rows[0].enrollments.id))
    : [];
  return (
    <>
      <h1>{student.fullName}</h1>
      <form action={saveStudent}>
        <input type="hidden" name="id" value={student.id} />
        <label className="field">Имя<input name="fullName" defaultValue={student.fullName} /></label>
        <label className="field">Телефон<input name="phone" defaultValue={student.phone} /></label>
        <button className="btn-navy" type="submit">Сохранить</button>
      </form>
      <p>Telegram: {student.telegramChatId ? "подключён" : "нет"}</p>
      <h2>Записи</h2>
      <ul>{rows.map((row) => <li key={row.enrollments.id}><a href={`/admin/enrollments/${row.enrollments.id}`}>{ticketNo(row.enrollments.id)}</a> · {row.courses.title} · {formatMoney(row.enrollments.priceDue)}</li>)}</ul>
      <h2>Последние оплаты</h2>
      <ul>{pays.map((payment) => <li key={payment.id}>{formatMoney(payment.amount)} · {payment.status}</li>)}</ul>
    </>
  );
}

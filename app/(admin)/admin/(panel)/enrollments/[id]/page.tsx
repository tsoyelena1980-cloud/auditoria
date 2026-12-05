import { desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { addPayment, confirmFromJournal, declineFromJournal, saveEnrollment, transferEnrollment } from "@/app/(admin)/admin/actions";
import { db } from "@/db";
import { cohorts, courses, enrollments, payments, students } from "@/db/schema";
import { enrollmentStatusLabel, formatMoney, paymentMethodLabel, paymentState, paymentStateLabel, sourceLabel, ticketNo } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { id } = await params;
  const query = await searchParams;
  const [row] = await db.select().from(enrollments).innerJoin(students, eq(students.id, enrollments.studentId)).innerJoin(cohorts, eq(cohorts.id, enrollments.cohortId)).innerJoin(courses, eq(courses.id, cohorts.courseId)).where(eq(enrollments.id, id)).limit(1);
  if (!row) notFound();
  const pays = await db.select().from(payments).where(eq(payments.enrollmentId, id)).orderBy(desc(payments.createdAt));
  const allCohorts = await db.select().from(cohorts).innerJoin(courses, eq(courses.id, cohorts.courseId));
  const paid = pays.reduce((sum, payment) => sum + (payment.status === "paid" ? payment.amount : payment.status === "refunded" ? -payment.amount : 0), 0);
  return (
    <>
      <h1>{ticketNo(row.enrollments.id)}</h1>
      {query.saved ? <p className="flash">Слушателю отправлено сообщение в бот.</p> : null}
      {query.error ? <p className="flash error">{query.error}</p> : null}
      <div className="filters">
        <form action={confirmFromJournal}>
          <input type="hidden" name="id" value={row.enrollments.id} />
          <button className="btn" type="submit">Подтвердить</button>
        </form>
        <form action={declineFromJournal}>
          <input type="hidden" name="id" value={row.enrollments.id} />
          <button className="btn-line" type="submit">Отклонить</button>
        </form>
      </div>
      <p>{row.students.fullName}, {row.students.phone}</p>
      <p>{row.courses.title}. Источник: {sourceLabel[row.enrollments.source]}. Telegram: {row.students.telegramChatId ? "подключён" : "не подключён"}</p>
      <p>К оплате {formatMoney(row.enrollments.priceDue)}, внесено {formatMoney(paid)} — {paymentStateLabel[paymentState(paid, row.enrollments.priceDue)]}</p>
      <form action={saveEnrollment}>
        <input type="hidden" name="id" value={row.enrollments.id} />
        <label className="field">Статус<select name="status" defaultValue={row.enrollments.status}>{Object.entries(enrollmentStatusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="field">Сумма к оплате<input name="priceDue" type="number" defaultValue={row.enrollments.priceDue} /></label>
        <label className="field">Заметка<textarea name="adminNote" defaultValue={row.enrollments.adminNote ?? ""} /></label>
        <button className="btn-navy" type="submit">Сохранить</button>
      </form>
      <h2>Оплата</h2>
      <ul>{pays.map((payment) => <li key={payment.id}>{formatMoney(payment.amount)} · {paymentMethodLabel[payment.method]} · {payment.status}</li>)}</ul>
      <form action={addPayment}>
        <input type="hidden" name="enrollmentId" value={id} />
        <label className="field">Сумма<input name="amount" type="number" required /></label>
        <label className="field">Способ<select name="method">{Object.entries(paymentMethodLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <button className="btn-line" type="submit">Отметить оплату</button>
      </form>
      <h2>Перевести в другой поток</h2>
      <form action={transferEnrollment}>
        <input type="hidden" name="id" value={id} />
        <label className="field">Поток<select name="cohortId">{allCohorts.map((item) => <option key={item.cohorts.id} value={item.cohorts.id}>{item.courses.title} · {item.cohorts.title}</option>)}</select></label>
        <button className="btn-line" type="submit">Перевести</button>
      </form>
    </>
  );
}

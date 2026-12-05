import { sql } from "drizzle-orm";
import { confirmFromJournal, declineFromJournal } from "@/app/(admin)/admin/actions";
import { db } from "@/db";
import { enrollmentStatusLabel, paymentState, paymentStateLabel, ticketNo } from "@/lib/format";

export const dynamic = "force-dynamic";

const STATUSES = ["new", "confirmed", "studying", "completed", "declined", "needs_contact"] as const;

export default async function EnrollmentsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; saved?: string; error?: string }> }) {
  const query = await searchParams;
  const q = query.q?.trim() ?? "";
  const status = STATUSES.includes(query.status as (typeof STATUSES)[number]) ? query.status! : "";
  const rows = await db.execute(sql`
    select e.id, e.status, e.price_due, s.full_name, s.phone, s.telegram_chat_id, co.title as course_title,
      coalesce(pay.paid, 0)::int as paid
    from enrollments e
    join students s on s.id = e.student_id
    join cohorts c on c.id = e.cohort_id
    join courses co on co.id = c.course_id
    left join (
      select enrollment_id, coalesce(sum(case when status = 'paid' then amount when status = 'refunded' then -amount else 0 end), 0) as paid
      from payments group by enrollment_id
    ) pay on pay.enrollment_id = e.id
    where (${q} = '' or s.full_name ilike ${"%" + q + "%"} or s.phone ilike ${"%" + q + "%"})
      and (${status} = '' or e.status::text = ${status})
    order by e.created_at desc
    limit 100
  `);
  const list = rowsOf(rows);
  return (
    <>
      <h1>Записи</h1>
      {query.saved ? <p className="flash">Слушателю отправлено сообщение в бот.</p> : null}
      {query.error ? <p className="flash error">{query.error}</p> : null}
      <p><a className="btn-navy" href="/admin/enrollments/new">Новая запись</a></p>
      <form className="filters">
        <input name="q" defaultValue={q} placeholder="Имя или телефон" />
        {status ? <input type="hidden" name="status" value={status} /> : null}
        <button className="btn-line" type="submit">Найти</button>
      </form>
      <div className="filters">
        <a className={status ? "btn-line" : "btn-line is-on"} href="/admin/enrollments">Все статусы</a>
        {STATUSES.map((item) => (
          <a key={item} className={status === item ? "btn-line is-on" : "btn-line"} href={`/admin/enrollments?status=${item}`}>
            {enrollmentStatusLabel[item]}
          </a>
        ))}
      </div>
      <p><a href={`/api/admin/export?q=${encodeURIComponent(q)}`}>Скачать CSV</a></p>
      <table className="sheet">
        <thead><tr><th>Талон</th><th>Слушатель</th><th>Курс</th><th>Статус</th><th>Оплата</th><th>Telegram</th><th>Решение</th></tr></thead>
        <tbody>
          {list.map((row) => (
            <tr key={row.id}>
              <td><a href={`/admin/enrollments/${row.id}`}>{ticketNo(row.id)}</a></td>
              <td>{row.full_name}<div>{row.phone}</div></td>
              <td>{row.course_title}</td>
              <td><span className={`status status-${row.status}`}>{enrollmentStatusLabel[row.status as keyof typeof enrollmentStatusLabel]}</span></td>
              <td>{paymentStateLabel[paymentState(Number(row.paid), Number(row.price_due))]}</td>
              <td>{row.telegram_chat_id ? "да" : "нет"}</td>
              <td>
                <div className="filters">
                  <form action={confirmFromJournal}>
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="returnTo" value="list" />
                    <button className="btn" type="submit">Подтвердить</button>
                  </form>
                  <form action={declineFromJournal}>
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="returnTo" value="list" />
                    <button className="btn-line" type="submit">Отклонить</button>
                  </form>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function rowsOf(result: unknown): Array<Record<string, string>> {
  if (result && typeof result === "object" && "rows" in result && Array.isArray((result as { rows: Array<Record<string, string>> }).rows)) {
    return (result as { rows: Array<Record<string, string>> }).rows;
  }
  return [];
}

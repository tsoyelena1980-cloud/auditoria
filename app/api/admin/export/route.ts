import { sql } from "drizzle-orm";
import { getServerSession } from "next-auth";
import * as XLSX from "xlsx";
import { db } from "@/db";
import { authOptions } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return new Response("unauthorized", { status: 401 });
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  const format = new URL(req.url).searchParams.get("format") || "csv";
  const result = await db.execute(sql`
    select e.id, e.status, e.source, e.price_due, e.created_at, s.full_name, s.phone,
      co.title as course, c.title as cohort, coalesce(pay.paid, 0)::int as paid
    from enrollments e
    join students s on s.id = e.student_id
    join cohorts c on c.id = e.cohort_id
    join courses co on co.id = c.course_id
    left join (
      select enrollment_id, coalesce(sum(case when status = 'paid' then amount when status = 'refunded' then -amount else 0 end), 0) as paid
      from payments group by enrollment_id
    ) pay on pay.enrollment_id = e.id
    where (${q} = '' or s.full_name ilike ${"%" + q + "%"} or s.phone ilike ${"%" + q + "%"})
    order by e.created_at desc
    limit 5000
  `);
  const rows = ("rows" in result ? result.rows : []) as Record<string, unknown>[];
  if (format === "xlsx") {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), "Записи");
    const buffer = XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
    return new Response(new Uint8Array(buffer), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": "attachment; filename=enrollments.xlsx",
      },
    });
  }
  const header = Object.keys(rows[0] ?? { id: "" });
  const csv = [header.join(","), ...rows.map((row) => header.map((key) => JSON.stringify(row[key] ?? "")).join(","))].join("\n");
  return new Response(`\uFEFF${csv}`, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": "attachment; filename=enrollments.csv" },
  });
}

import { desc } from "drizzle-orm";
import { db } from "@/db";
import { auditLog } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function Page() {
  const rows = await db.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(100);
  return (
    <>
      <h1>Журнал действий</h1>
      <table className="sheet">
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{row.createdAt.toLocaleString("ru-RU")}</td>
              <td>{row.action}</td>
              <td>{row.entity}</td>
              <td>{row.entityId}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

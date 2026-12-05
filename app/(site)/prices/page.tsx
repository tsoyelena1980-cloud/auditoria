import { ScheduleTable } from "@/components/site/ScheduleTable";
import { getOpenCohorts, getShell } from "@/lib/public-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Цены" };

export default async function PricesPage() {
  const [cohorts, shell] = await Promise.all([getOpenCohorts("", ""), getShell()]);
  return (
    <section className="wrap section">
      <p className="kicker">Цены</p>
      <h1>Сколько стоит поток</h1>
      <p>Цена указана за весь курс. Если действует ранняя запись, в таблице уже меньшая сумма. Оплата: наличные, карта, перевод. Онлайн-оплата — следующий этап.</p>
      <ScheduleTable cohorts={cohorts} timeZone={shell.timeZone} />
    </section>
  );
}

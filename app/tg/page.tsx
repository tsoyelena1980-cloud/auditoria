import { EnrollMiniApp } from "./EnrollMiniApp";
import { formatDate, formatMoney, formatTime, seatsLabel } from "@/lib/format";
import { getOpenCohorts, getShell } from "@/lib/public-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Запись" };

export default async function TelegramEnrollPage() {
  const [cohorts, shell] = await Promise.all([getOpenCohorts("", ""), getShell()]);
  return (
    <EnrollMiniApp
      phone={shell.contacts.phoneDisplay}
      cohorts={cohorts.map((cohort) => ({
        id: cohort.id,
        courseTitle: cohort.courseTitle,
        when: `${formatDate(new Date(cohort.startAt), shell.timeZone)}, ${formatTime(new Date(cohort.startAt), shell.timeZone)}`,
        price: formatMoney(cohort.currentPrice),
        seats: seatsLabel(cohort.seatsLeft),
        color: cohort.colorCode,
        full: cohort.seatsLeft <= 0,
      }))}
    />
  );
}

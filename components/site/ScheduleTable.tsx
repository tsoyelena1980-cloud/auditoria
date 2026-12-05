import { formatDate, formatMoney, formatTime, languageLabel, seatsLabel } from "@/lib/format";
import type { PublicCohort } from "@/lib/public-data";
import { EnrollButton } from "./EnrollButton";

export function ScheduleTable({
  cohorts,
  timeZone,
  empty,
}: {
  cohorts: PublicCohort[];
  timeZone: string;
  empty?: string;
}) {
  if (!cohorts.length) return <p>{empty ?? "Сейчас нет открытого набора с такими условиями."}</p>;
  return (
    <div className="sheet-wrap">
      <table className="sheet">
        <thead>
          <tr>
            <th>Направление</th>
            <th>Дата</th>
            <th>Время</th>
            <th>Язык</th>
            <th>Цена</th>
            <th>Места</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {cohorts.map((cohort) => {
            const start = new Date(cohort.startAt);
            return (
              <tr key={cohort.id} className="spine" style={{ ["--spine" as string]: cohort.colorCode }}>
                <td>
                  {cohort.courseTitle}
                  <div className="kicker">{cohort.scheduleText}</div>
                </td>
                <td className="mono">{formatDate(start, timeZone)}</td>
                <td className="mono">{formatTime(start, timeZone)}</td>
                <td>{languageLabel[cohort.language]}</td>
                <td>{formatMoney(cohort.currentPrice)}</td>
                <td style={{ color: cohort.seatsLeft <= 4 ? "var(--brick)" : undefined }}>{seatsLabel(cohort.seatsLeft)}</td>
                <td>
                  {cohort.seatsLeft > 0 ? (
                    <EnrollButton cohortId={cohort.id} courseId={cohort.courseId} source="course_page" className="btn-line">
                      Записаться
                    </EnrollButton>
                  ) : (
                    <EnrollButton courseId={cohort.courseId} source="course_page" className="btn-line">
                      В лист ожидания
                    </EnrollButton>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

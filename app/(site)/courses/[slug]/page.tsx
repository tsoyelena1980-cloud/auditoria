import { existsSync } from "node:fs";
import path from "node:path";
import { notFound } from "next/navigation";
import { ScheduleTable } from "@/components/site/ScheduleTable";
import { faqs } from "@/lib/content";
import { renderSimpleMarkdown } from "@/lib/markdown";
import { getCoursePage, getShell } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export default async function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getCoursePage(slug);
  if (!data) notFound();
  const shell = await getShell();
  return (
    <article className="wrap section">
      <p className="kicker" style={{ color: data.course.colorCode }}>{data.course.title}</p>
      <h1>{data.course.outcome}</h1>
      <p>{data.course.audience}</p>
      <div className="prose" dangerouslySetInnerHTML={{ __html: renderSimpleMarkdown(data.course.descriptionMd) }} />
      <div className="prose" dangerouslySetInnerHTML={{ __html: renderSimpleMarkdown(data.course.programMd) }} />
      {data.teachers.length ? (
        <div className="teachers">
          {data.teachers.map((teacher) => {
            const file = teacher.photo?.replace(/^\/+/, "") ?? "";
            const photo = file && existsSync(path.join(process.cwd(), "public", file)) ? `/${file}` : "";
            return (
              <article key={teacher.id} className="teacher">
                {photo ? <img src={photo} alt="" /> : <div className="monogram">{teacher.fullName.split(" ").slice(0, 2).map((part) => part[0]).join("")}</div>}
                <div>
                  <strong>{teacher.fullName}</strong>
                  <p>{teacher.bio}</p>
                </div>
              </article>
            );
          })}
        </div>
      ) : null}
      <h2>Открытые группы</h2>
      <ScheduleTable cohorts={data.cohorts} timeZone={shell.timeZone} empty="Открытых групп нет. Оставьте заявку через «Записаться»." />
      <h2>Вопросы по курсу</h2>
      {faqs.map((item) => (
        <details key={item.q} className="faq">
          <summary>{item.q}</summary>
          <p>{item.a}</p>
        </details>
      ))}
      <noscript>
        <p>Чтобы записаться без скриптов, откройте страницу с включённым JavaScript или позвоните в центр.</p>
      </noscript>
    </article>
  );
}

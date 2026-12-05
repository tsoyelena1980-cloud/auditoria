import { existsSync } from "node:fs";
import path from "node:path";
import { getPublicTeachers } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export const metadata = { title: "Преподаватели" };

export default async function TeachersPage() {
  const teachers = await getPublicTeachers();
  return (
    <section className="wrap section">
      <p className="kicker">Преподаватели</p>
      <h1>Кто ведёт занятия</h1>
      <div className="teachers">
        {teachers.map((teacher) => (
          <article key={teacher.id} className="teacher">
            {teacher.photo && existsSync(path.join(process.cwd(), "public", teacher.photo.replace(/^\//, ""))) ? (
              <img src={teacher.photo} alt="" />
            ) : (
              <div className="monogram">{teacher.fullName.split(" ").slice(0, 2).map((part) => part[0]).join("")}</div>
            )}
            <div>
              <h2 style={{ margin: 0, fontSize: 28 }}>{teacher.fullName}</h2>
              <p>{teacher.bio}</p>
              <p className="kicker">{teacher.courses.map((course) => course.title).join(", ")}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

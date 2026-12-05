import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { CourseForm } from "@/components/admin/CourseForm";
import { db } from "@/db";
import { courses } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function EditCoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [course] = await db.select().from(courses).where(eq(courses.id, id)).limit(1);
  if (!course) notFound();
  return (
    <>
      <h1>{course.title}</h1>
      <CourseForm course={course} />
    </>
  );
}

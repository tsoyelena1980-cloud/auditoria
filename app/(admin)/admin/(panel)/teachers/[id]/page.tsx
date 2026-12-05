import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { TeacherForm } from "@/components/admin/TeacherForm";
import { db } from "@/db";
import { teachers } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [teacher] = await db.select().from(teachers).where(eq(teachers.id, id)).limit(1);
  if (!teacher) notFound();
  return (<><h1>{teacher.fullName}</h1><TeacherForm teacher={teacher} /></>);
}

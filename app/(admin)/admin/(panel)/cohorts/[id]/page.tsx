import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { CohortForm } from "@/components/admin/CohortForm";
import { db } from "@/db";
import { cohorts } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function EditCohortPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [cohort] = await db.select().from(cohorts).where(eq(cohorts.id, id)).limit(1);
  if (!cohort) notFound();
  return (<><h1>{cohort.title}</h1><CohortForm cohort={cohort} /></>);
}

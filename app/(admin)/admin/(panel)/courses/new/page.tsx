import { CourseForm } from "@/components/admin/CourseForm";

export const dynamic = "force-dynamic";

export default function NewCoursePage() {
  return (
    <>
      <h1>Новое направление</h1>
      <CourseForm />
    </>
  );
}

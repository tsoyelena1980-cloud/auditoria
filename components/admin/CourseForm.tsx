import type { Course } from "@/db/schema";
import { deleteCourse, saveCourse } from "@/app/(admin)/admin/actions";

export function CourseForm({ course }: { course?: Course }) {
  return (
    <>
      <form action={saveCourse}>
        {course ? <input type="hidden" name="id" value={course.id} /> : null}
        <label className="field">Название<input name="title" defaultValue={course?.title} required /></label>
        <label className="field">Slug<input name="slug" defaultValue={course?.slug} required /></label>
        <label className="field">Заголовок по результату<input name="outcome" defaultValue={course?.outcome} /></label>
        <label className="field">Коротко<textarea name="shortDescription" defaultValue={course?.shortDescription} /></label>
        <label className="field">Для кого<textarea name="audience" defaultValue={course?.audience} /></label>
        <label className="field">Описание<textarea name="descriptionMd" rows={5} defaultValue={course?.descriptionMd} /></label>
        <label className="field">Программа<textarea name="programMd" rows={8} defaultValue={course?.programMd} /></label>
        <label className="field">Обложка<input name="coverImage" defaultValue={course?.coverImage ?? ""} /></label>
        <label className="field">Цвет<input name="colorCode" defaultValue={course?.colorCode ?? "#1F3A5F"} /></label>
        <label className="field">Порядок<input name="sortOrder" type="number" defaultValue={course?.sortOrder ?? 0} /></label>
        <label className="field"><span><input type="checkbox" name="isPublished" defaultChecked={course?.isPublished ?? true} /> Показывать на сайте</span></label>
        <button className="btn-navy" type="submit">Сохранить</button>
      </form>
      {course ? (
        <form action={deleteCourse}>
          <input type="hidden" name="id" value={course.id} />
          <button className="btn-line" type="submit">Удалить</button>
        </form>
      ) : null}
    </>
  );
}

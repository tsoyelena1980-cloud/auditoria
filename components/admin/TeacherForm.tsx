import { deleteTeacher, saveTeacher } from "@/app/(admin)/admin/actions";
import type { Teacher } from "@/db/schema";

export function TeacherForm({ teacher }: { teacher?: Teacher }) {
  return (
    <>
      <form action={saveTeacher}>
        {teacher ? <input type="hidden" name="id" value={teacher.id} /> : null}
        <label className="field">Имя<input name="fullName" required defaultValue={teacher?.fullName} /></label>
        <label className="field">Опыт<input name="bio" defaultValue={teacher?.bio} /></label>
        <label className="field">Фото, путь<input name="photo" defaultValue={teacher?.photo ?? ""} /></label>
        <button className="btn-navy" type="submit">Сохранить</button>
      </form>
      {teacher ? <form action={deleteTeacher}><input type="hidden" name="id" value={teacher.id} /><button className="btn-line" type="submit">Удалить</button></form> : null}
    </>
  );
}

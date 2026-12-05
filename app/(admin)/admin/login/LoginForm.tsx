import { loginAdmin, setAdminPassword } from "@/app/(admin)/admin/actions";
import { ADMIN_EMAIL } from "@/lib/admin-email";
import { Mark } from "@/components/site/Mark";

export function LoginForm({ error, saved, allowPasswordSetup }: { error?: string; saved?: string; allowPasswordSetup?: boolean }) {
  return (
    <main className="login">
      <Mark />
      <p className="kicker">Служебный вход</p>
      <h1>Журнал центра</h1>
      {error ? <p className="flash error">{error}</p> : null}
      {saved ? <p className="flash">Пароль сохранён. Войдите с ним.</p> : null}
      <form action={loginAdmin}>
        <label className="field">Почта<input name="email" type="email" autoComplete="username" defaultValue={ADMIN_EMAIL} required /></label>
        <label className="field">Пароль<input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="btn-navy" type="submit">Войти</button>
      </form>
      {allowPasswordSetup ? (
        <p>Если свой пароль ещё не задавали, сначала заполните блок ниже и сохраните его. Пока он не задан, вход открывает временный пароль auditoria-admin.</p>
      ) : (
        <p>Если пароль ещё не меняли, войдите с временным auditoria-admin. Свой задаётся после входа, в настройках журнала.</p>
      )}
      {allowPasswordSetup ? (
        <>
          <h2>Установить пароль</h2>
          <p>{ADMIN_EMAIL}</p>
          <form action={setAdminPassword}>
            <label className="field">
              Новый пароль
              <input name="password" type="password" autoComplete="new-password" minLength={8} required />
            </label>
            <label className="field">
              Повтор пароля
              <input name="passwordConfirm" type="password" autoComplete="new-password" minLength={8} required />
            </label>
            <button className="btn-line" type="submit">Установить пароль</button>
          </form>
        </>
      ) : null}
    </main>
  );
}

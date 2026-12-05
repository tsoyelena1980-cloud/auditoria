# Учебный центр «Аудитория»

Сайт записи на курсы: лендинг, окно записи, журнал администратора и напоминание в Telegram. Стек: Next.js, PostgreSQL, Drizzle, Auth.js.

## Локально

Нужны Node.js 22 и pnpm. Docker не обязателен: `pnpm db:local` поднимает PostgreSQL в `%LOCALAPPDATA%\auditoria-pg`.

```bash
pnpm install
pnpm db:local
pnpm db:setup
pnpm dev
```

Журнал: http://localhost:3000/admin  
Администратор: `tsoyelena1980@gmail.com`. Пароль задаётся полем на странице входа и в настройках журнала. Пока свой пароль не установлен, действует `auditoria-admin`.

Если есть Docker: `pnpm db:up`, затем `pnpm db:setup`. Строка подключения — в `.env`.

## Видео героя

```bash
pnpm media
```

Скрипт `scripts/build-hero-media.sh` скачивает ролики Mixkit, собирает бесшовную петлю и кладёт файлы в `public/media`. Нужны Git Bash и ffmpeg. Сложение таймкодов считает awk: в Git Bash нет `bc`.

Фото Unsplash иногда отвечают 401. Тогда блоки курсов остаются на цветовых корешках, видео героя работает.

## Telegram

Бот создаётся в Telegram у @BotFather командой `/newbot`. Имя: «Аудитория». Адрес, например, `auditoria_center_bot`. Токен и адрес без @ впишите в `.env`: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`.

Команды бота: расписание, курсы, мои записи, контакты. Ссылка из талона привязывает чат и включает напоминание за день до старта.

Локально: `pnpm bot:poll`.  
На проде: `pnpm telegram:webhook`, затем в настройках журнала кнопка «Привязать».

Напоминание — одно, в 10:00 по Ташкенту за день до старта. Cron Vercel Hobby: `0 5 * * *` (05:00 UTC). Секрет: `CRON_SECRET`.

## Проверка

```bash
pnpm test
pnpm build
```

Тесты считают время отправки напоминания, склейку с подтверждением «завтра» и перенос даты.

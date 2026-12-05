import { existsSync } from "node:fs";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const databaseDir = path.join(process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || ".", "AppData", "Local"), "auditoria-pg");
const postgres = new EmbeddedPostgres({
  databaseDir,
  user: "auditoria",
  password: "auditoria",
  port: 5432,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});

async function main() {
  const ready = existsSync(path.join(databaseDir, "PG_VERSION"));
  if (!ready) {
    console.log("Инициализация Postgres в", databaseDir);
    await postgres.initialise();
  }
  await postgres.start();
  try {
    await postgres.createDatabase("auditoria");
    console.log("Создана база auditoria");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/already exists|уже существует/i.test(message)) console.log("База auditoria:", message);
  }
  console.log("Postgres слушает 127.0.0.1:5432 — база auditoria, пользователь auditoria");
  await new Promise(() => {});
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

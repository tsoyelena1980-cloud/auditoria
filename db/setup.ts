import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "./index";
import { seed } from "./seed";

async function main() {
  await migrate(db, { migrationsFolder: "./db/migrations" });
  await seed();
  await pool.end();
}

main().catch(async (error) => {
  console.error(error);
  await pool.end();
  process.exit(1);
});

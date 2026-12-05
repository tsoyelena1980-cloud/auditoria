import { existsSync } from "node:fs";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

const globalStore = globalThis as unknown as { __auditoriaPool?: Pool };

function createPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL не задан");
  const local = /localhost|127\.0\.0\.1/.test(url);
  return new Pool({
    connectionString: url,
    max: 10,
    idleTimeoutMillis: 1000,
    connectionTimeoutMillis: 4000,
    allowExitOnIdle: true,
    ssl: local ? undefined : { rejectUnauthorized: false },
  });
}

export const pool = globalStore.__auditoriaPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalStore.__auditoriaPool = pool;

export const db = drizzle(pool, { schema });
export type Database = typeof db;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

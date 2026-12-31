import { mkdir } from "node:fs/promises";
import { accounts } from "./schema";
import * as schema from "./schema";
import { reset, type Db } from "./crm";

// Kept on globalThis so a hot reload in development reuses the connection.
const shared = globalThis as { crmDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  shared.crmDb ??= connect().catch((error) => {
    shared.crmDb = undefined;
    throw error;
  });
  return shared.crmDb;
}

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) return connectPostgres(url);
  if (process.env.NODE_ENV === "production") throw new Error("DATABASE_URL is not set");
  await mkdir(".data", { recursive: true });
  return openLocal(".data/crm");
}

async function connectPostgres(url: string): Promise<Db> {
  const { default: postgres } = await import("postgres");
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const local = ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
  // Supabase's transaction pooler does not support prepared statements. Stay on
  // postgres 3: with them off, version 4.4 fails on enum columns.
  return drizzle(postgres(url, { prepare: false, ssl: local ? false : "require" }), { schema });
}

/** A Postgres that runs inside this process: in a folder, or in memory for tests. */
export async function openLocal(folder?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const db = drizzle(await PGlite.create(folder), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  if (!(await db.$count(accounts))) await reset(db);
  return db;
}

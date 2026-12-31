// Applies the migrations in drizzle/ to DATABASE_URL.
import { existsSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { openPostgres } from "../lib/server/postgres.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

// On Vercel, a preview of a branch must not change the live database.
if (process.env.VERCEL && process.env.VERCEL_ENV !== "production") {
  console.log("Not a production deployment: migrations skipped");
} else {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const client = openPostgres(url);
  try {
    await migrate(drizzle(client), { migrationsFolder: "drizzle" });
    console.log("Database is up to date");
  } finally {
    await client.end();
  }
}

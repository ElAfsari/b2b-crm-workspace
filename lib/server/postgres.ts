import postgres from "postgres";

/** Opens a Postgres server, such as one from Neon or Supabase. */
export function openPostgres(address: string) {
  const url = new URL(address);
  // Hosts add options such as `channel_binding`, which this driver would send to
  // the server as settings, and connection poolers refuse those.
  url.search = "";
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  return postgres(url.href, {
    // Transaction poolers may not support prepared statements. Stay on postgres 3:
    // with them off, version 4.4 fails on enum columns.
    prepare: false,
    ssl: local ? false : "require",
    // Seconds. Many short-lived server processes share the database's connections.
    idle_timeout: 20,
  });
}

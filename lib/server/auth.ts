import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { reset } from "./crm";
import { getDb } from "./db";
import { logins, rateLimits, sessions, users, verifications } from "./schema";

async function createAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") throw new Error("BETTER_AUTH_SECRET is not set");
  const db = await getDb();
  return betterAuth({
    secret: secret ?? "development-only-secret-never-used-in-production",
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: users,
        session: sessions,
        account: logins,
        verification: verifications,
        rateLimit: rateLimits,
      },
    }),
    emailAndPassword: { enabled: true },
    // Counted in the database because a deployment can run as many processes.
    rateLimit: { storage: "database" },
    databaseHooks: {
      // New users start with their own copy of the demo records.
      user: { create: { after: (user) => reset(db, user.id) } },
    },
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  auth ??= createAuth().catch((error) => {
    auth = undefined;
    throw error;
  });
  return auth;
}

/** The signed-in user, or null. */
export async function getUser(headers: Headers) {
  const session = await (await getAuth()).api.getSession({ headers });
  return session?.user ?? null;
}

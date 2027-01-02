import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { anonymous } from "better-auth/plugins";
import { and, eq, lt } from "drizzle-orm";
import { DEMO_DAYS } from "../demo";
import { reset, type Db } from "./crm";
import { getDb } from "./db";
import { addSamples } from "./operations";
import { logins, rateLimits, sessions, users, verifications } from "./schema";

/** Where the app runs: BETTER_AUTH_URL, or on Vercel the addresses it reports. */
export function addresses(env: Record<string, string | undefined> = process.env) {
  const https = (host?: string) => (host ? [`https://${host}`] : []);
  const live = env.VERCEL_ENV === "production" ? https(env.VERCEL_PROJECT_PRODUCTION_URL) : [];
  const own = [...live, ...https(env.VERCEL_BRANCH_URL), ...https(env.VERCEL_URL)];
  return { baseURL: env.BETTER_AUTH_URL || own[0], trustedOrigins: own };
}

const removeOldDemos = (db: Db) =>
  db
    .delete(users)
    .where(and(eq(users.isAnonymous, true), lt(users.createdAt, new Date(Date.now() - DEMO_DAYS * 86_400_000))));

async function createAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") throw new Error("BETTER_AUTH_SECRET is not set");
  const db = await getDb();
  return betterAuth({
    ...addresses(),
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
    rateLimit: {
      storage: "database",
      // Per address. Each demo visit adds a user with a set of records.
      customRules: { "/sign-in/anonymous": { window: 60 * 60, max: 20 } },
    },
    // Opens the demo without an account.
    plugins: [anonymous({ generateName: () => "Demo visitor" })],
    databaseHooks: {
      // New users start with their own copy of the demo records.
      user: {
        create: {
          after: async (user) => {
            await reset(db, user.id);
            if (!user.isAnonymous) return;
            await addSamples(db, user.id);
            await removeOldDemos(db).catch((error) => console.error("Could not remove old demo users:", error));
          },
        },
      },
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

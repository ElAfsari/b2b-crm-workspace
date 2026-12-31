import { eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";
import { addresses, getAuth, getUser } from "./auth";
import { workspace } from "./crm";
import { getDb } from "./db";
import { users } from "./schema";

vi.mock("./db", async (original) => {
  const { openLocal } = await original<typeof import("./db")>();
  const db = openLocal();
  return { getDb: () => db };
});

const vercel = { VERCEL_PROJECT_PRODUCTION_URL: "crm.vercel.app", VERCEL_URL: "crm-abc.vercel.app" };

it("uses the live address in production and the preview's own elsewhere", () => {
  expect(addresses({ ...vercel, VERCEL_ENV: "production" })).toEqual({
    baseURL: "https://crm.vercel.app",
    trustedOrigins: ["https://crm.vercel.app", "https://crm-abc.vercel.app"],
  });
  expect(addresses({ ...vercel, VERCEL_ENV: "preview" }).trustedOrigins).toEqual(["https://crm-abc.vercel.app"]);
});

it("prefers BETTER_AUTH_URL, and guesses nothing outside Vercel", () => {
  expect(addresses({ ...vercel, VERCEL_ENV: "production", BETTER_AUTH_URL: "https://crm.example.com" }).baseURL).toBe("https://crm.example.com");
  expect(addresses({})).toEqual({ baseURL: undefined, trustedOrigins: [] });
});

it("gives each demo visitor their own records, and removes old demos only", async () => {
  const db = await getDb();
  const visit = async () => {
    const response = await (await getAuth()).api.signInAnonymous({ asResponse: true });
    const cookie = response.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
    return (await getUser(new Headers({ cookie })))!;
  };
  const first = await visit();
  expect(first).toMatchObject({ name: "Demo visitor", isAnonymous: true });
  const old = new Date(Date.now() - 8 * 86_400_000);
  await db.update(users).set({ createdAt: old }).where(eq(users.id, first.id));
  await db.insert(users).values({ id: "real", name: "Real", email: "real@example.test", createdAt: old });

  const second = await visit();
  expect((await workspace(db, second.id)).deals.length).toBeGreaterThan(0);
  expect((await workspace(db, first.id)).accounts).toEqual([]);
  expect((await db.select().from(users)).map(({ id }) => id).sort()).toEqual([second.id, "real"].sort());
}, 30_000);

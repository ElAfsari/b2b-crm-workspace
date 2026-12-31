import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { analyse, create, list, remind, remove, reset, review, update, workspace, type Db } from "./crm";
import { openLocal } from "./db";
import { contacts, users } from "./schema";

// Tests must never reach the real, paid API. Without Claude, the rules answer.
vi.mock("./claude", () => ({ askClaude: () => Promise.reject(), isNotConnected: () => true }));

let db: Db;
let data: Awaited<ReturnType<typeof workspace>>;
const ME = "me";
const OTHER = "other";
const MISSING = "00000000-0000-4000-8000-000000000000";

beforeEach(async () => {
  if (!db) {
    db = await openLocal();
    await db.insert(users).values([ME, OTHER].map((id) => ({ id, name: id, email: `${id}@example.test` })));
  }
  await reset(db, ME);
  await reset(db, OTHER);
  data = await workspace(db, ME);
}, 30_000);

const task = (values: object = {}) => ({
  account: data.accounts[0].id,
  title: "Call",
  due: "2027-01-10",
  status: "Open",
  priority: "Low",
  ...values,
});

it("starts with linked demo records in order", () => {
  expect(data.accounts.map((a) => a.name).slice(0, 2)).toEqual(["Maison Atlas", "Northstar Retail"]);
  expect(data.tasks).toHaveLength(6);
  expect(data.contacts[0].account).toBe(data.accounts[0].id);
  expect(Object.keys(data.accounts[0])).toEqual(["id", "name", "region"]);
});

describe("records", () => {
  it("adds a trimmed record at the top", async () => {
    const created = await create(db, ME, "accounts", { name: "  Acme ", region: "Spain", id: MISSING, extra: 1 });
    expect(created).toEqual({ id: expect.any(String), name: "Acme", region: "Spain" });
    expect(created.id).not.toBe(MISSING);
    expect((await workspace(db, ME)).accounts[0]).toEqual(created);
  });

  it("changes only the fields sent", async () => {
    const before = data.tasks[0];
    expect(await update(db, ME, "tasks", before.id, { status: "Completed" })).toEqual({ ...before, status: "Completed" });
    await expect(update(db, ME, "tasks", before.id, { nope: 1 })).rejects.toThrow("Nothing to change");
  });

  it("rejects bad values", async () => {
    await expect(create(db, ME, "accounts", { name: " ", region: "x" })).rejects.toThrow("Company name is required");
    await expect(create(db, ME, "accounts", { name: "x".repeat(121), region: "x" })).rejects.toThrow("at most 120");
    await expect(create(db, ME, "tasks", task({ due: "2027-02-30" }))).rejects.toThrow("valid date");
    await expect(create(db, ME, "tasks", task({ status: "Nope" }))).rejects.toThrow("Status must be one of");
    await expect(create(db, ME, "tasks", task({ account: "a1" }))).rejects.toThrow("Select a valid account");
    await expect(create(db, ME, "tasks", task({ account: MISSING }))).rejects.toThrow("Select a valid account");
  });

  it("reports missing records", async () => {
    await expect(update(db, ME, "accounts", MISSING, { name: "x" })).rejects.toMatchObject({ status: 404 });
    await expect(remove(db, ME, "tasks", "not-an-id")).rejects.toMatchObject({ status: 404 });
  });

  it("protects accounts that still have records", async () => {
    await expect(remove(db, ME, "accounts", data.accounts[0].id)).rejects.toMatchObject({ status: 409 });
    const { id } = await create(db, ME, "accounts", { name: "Empty", region: "x" });
    await remove(db, ME, "accounts", id as string);
    expect((await workspace(db, ME)).accounts).toHaveLength(6);
  });
});

describe("conversations", () => {
  const message = "Our delivery is delayed. Urgent update please!";

  it("creates a linked task and an activity, and keeps the task when deleted", async () => {
    const conversation = await analyse(db, ME, { account: data.accounts[0].id, message, today: "2027-01-10" });
    expect(conversation).toMatchObject({ topic: "Delivery", priority: "High", status: "Needs review" });
    const after = await workspace(db, ME);
    expect(after.tasks[0]).toMatchObject({ title: "Review: Delivery", due: "2027-01-10", conversation: conversation.id });
    expect(after.activities[0].type).toBe("Agent");

    await remove(db, ME, "conversations", conversation.id);
    expect((await workspace(db, ME)).tasks[0]).toMatchObject({ title: "Review: Delivery", conversation: null });
  });

  it("saves nothing when the account does not exist", async () => {
    await expect(analyse(db, ME, { account: MISSING, message })).rejects.toThrow("Select a valid account");
    expect(await workspace(db, ME)).toEqual(data);
  });

  it("saves the reviewed draft", async () => {
    const { id } = await analyse(db, ME, { account: data.accounts[0].id, message });
    expect(await review(db, ME, id, { draft: "Edited" })).toMatchObject({ draft: "Edited", status: "Reviewed" });
  });
});

it("logs one reminder per due task per day", async () => {
  await create(db, ME, "tasks", task({ due: "2020-01-01" }));
  const { count } = await remind(db, ME, { today: "2020-01-01" });
  expect(count).toBe(1);
  expect((await workspace(db, ME)).activities[0].note).toBe("Reminder: Call is due today");
  expect(await remind(db, ME, { today: "2020-01-01" })).toEqual({ count: 0 });
  expect(await remind(db, ME, { today: "2020-01-02" })).toEqual({ count: 1 });
});

describe("users", () => {
  it("never share records", async () => {
    const theirs = await workspace(db, OTHER);
    const ids = (d: typeof data) => Object.values(d).flatMap((records) => records.map((record) => record.id));
    expect(ids(theirs)).toHaveLength(24);
    expect(ids(theirs).filter((id) => ids(data).includes(id))).toEqual([]);
    for (const tab of ["accounts", "contacts", "activities", "tasks"] as const) {
      expect(await list(db, ME, tab)).toEqual(data[tab]);
    }
  });

  it("cannot change, delete or link to another user's records", async () => {
    const { id: conversation } = await analyse(db, OTHER, { account: (await list(db, OTHER, "accounts"))[0].id, message: "Hi" });
    const theirs = await workspace(db, OTHER);
    const account = theirs.accounts[0].id;
    const missing = { status: 404 };
    const badAccount = "Select a valid account";

    await expect(update(db, ME, "accounts", account, { name: "Mine" })).rejects.toMatchObject(missing);
    for (const tab of ["accounts", "contacts", "activities", "tasks"] as const) {
      await expect(remove(db, ME, tab, theirs[tab].at(-1)!.id)).rejects.toMatchObject(missing);
    }
    await expect(remove(db, ME, "conversations", conversation)).rejects.toMatchObject(missing);
    await expect(review(db, ME, conversation, { draft: "x" })).rejects.toMatchObject(missing);
    await expect(create(db, ME, "tasks", task({ account }))).rejects.toThrow(badAccount);
    await expect(update(db, ME, "tasks", data.tasks[0].id, { account })).rejects.toThrow(badAccount);
    await expect(analyse(db, ME, { account, message: "Hi" })).rejects.toThrow(badAccount);

    expect(await workspace(db, OTHER)).toEqual(theirs);
  });

  it("cannot set the owner through the request body", async () => {
    await create(db, ME, "accounts", { name: "Acme", region: "x", userId: OTHER });
    await update(db, ME, "accounts", data.accounts[0].id, { name: "New", userId: OTHER });
    expect((await workspace(db, ME)).accounts).toHaveLength(7);
    expect((await workspace(db, OTHER)).accounts).toHaveLength(6);
  });

  it("are untouched by another user's reminders and reset", async () => {
    const theirs = await workspace(db, OTHER);
    await remind(db, ME, { today: "2099-01-01" });
    await reset(db, ME);
    expect(await workspace(db, OTHER)).toEqual(theirs);
  });

  it("are kept apart by the database itself", async () => {
    const account = (await list(db, OTHER, "accounts"))[0].id;
    await expect(db.insert(contacts).values({ userId: ME, account, name: "x", email: "x@x" })).rejects.toThrow();
  });

  it("take their records with them when deleted", async () => {
    await db.insert(users).values({ id: "gone", name: "x", email: "gone@example.test" });
    await reset(db, "gone");
    await db.delete(users).where(eq(users.id, "gone"));
    expect((await workspace(db, "gone")).accounts).toEqual([]);
  });
});

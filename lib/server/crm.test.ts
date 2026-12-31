import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { analyse, create, importRecords, list, remind, remove, reset, review, update, workspace, type Db } from "./crm";
import { TABS } from "../crm/types";
import { parseCsv, toCsv } from "../crm/csv";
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

it("keeps deals, with a whole number as their value", async () => {
  const deal = { account: data.accounts[0].id, title: "Order", value: "12000", stage: "Lead", close: "2027-02-01" };
  const created = await create(db, ME, "deals", deal);
  expect(created).toEqual({ ...deal, id: expect.any(String), value: 12000 });
  expect(await update(db, ME, "deals", created.id as string, { stage: "Won" })).toMatchObject({ stage: "Won", value: 12000 });
  for (const value of ["", "12,000", "1.5", -1, 1e12, null, "1e3"]) {
    await expect(create(db, ME, "deals", { ...deal, value })).rejects.toThrow("Value must be");
  }
});

describe("importing", () => {
  const rowsOf = (tab: (typeof TABS)[number], source = data) =>
    parseCsv(
      tab,
      toCsv(
        tab,
        source[tab].map((record) => ({
          ...record,
          ...("date" in record && { date: (record.date as Date).toISOString() }),
          ...("account" in record && { account: source.accounts.find(({ id }) => id === record.account)!.name }),
        })),
      ),
    );

  it("adds nothing when an export is imported again", async () => {
    for (const tab of TABS) {
      expect(await importRecords(db, ME, tab, { rows: rowsOf(tab) })).toEqual({ added: 0, skipped: data[tab].length });
    }
    expect(await workspace(db, ME)).toEqual(data);
  });

  it("restores an export, in the same order", async () => {
    for (const tab of ["deals", "tasks", "activities"] as const) {
      for (const { id } of data[tab]) await remove(db, ME, tab, id);
      await importRecords(db, ME, tab, { rows: rowsOf(tab) });
    }
    const after = await workspace(db, ME);
    for (const tab of ["deals", "tasks", "activities"] as const) expect(rowsOf(tab, after)).toEqual(rowsOf(tab));
  });

  it("fills in optional fields and finds accounts in any case", async () => {
    const rows = [{ account: "maison ATLAS", title: "Call", due: "2027-02-01" }];
    expect(await importRecords(db, ME, "tasks", { rows })).toEqual({ added: 1, skipped: 0 });
    expect((await workspace(db, ME)).tasks[0]).toMatchObject({ account: data.accounts[0].id, status: "Open", priority: "Medium" });
    const note = { account: "Maison Atlas", type: "Call", note: "Old", date: "2020-05-01" };
    await importRecords(db, ME, "activities", { rows: [note] });
    expect((await workspace(db, ME)).activities.at(-1)!.date.toISOString()).toBe("2020-05-01T12:00:00.000Z");
  });

  it("saves nothing if any row is wrong, and says which", async () => {
    const good = { account: "Maison Atlas", name: "A", email: "a@example.test" };
    await create(db, OTHER, "accounts", { name: "Only theirs", region: "x" });
    const rows = [good, {}, { ...good, email: "no" }, { ...good, account: "Only theirs" }];
    await expect(importRecords(db, ME, "contacts", { rows })).rejects.toThrow(
      'Row 4: Enter a valid email\nRow 5: There is no account named "Only theirs"',
    );
    await expect(importRecords(db, ME, "contacts", { rows: Array(1001).fill(good) })).rejects.toThrow("at most 1000");
    await expect(importRecords(db, ME, "contacts", { rows: [null] })).rejects.toThrow("JSON object");
    expect(await workspace(db, ME)).toEqual(data);
  });

  it("refuses an account name that two accounts share", async () => {
    await create(db, ME, "accounts", { name: "Maison Atlas", region: "Spain" });
    const rows = [{ account: "Maison Atlas", name: "A", email: "a@example.test" }];
    await expect(importRecords(db, ME, "contacts", { rows })).rejects.toThrow("More than one account");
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
    expect(ids(theirs)).toHaveLength(32);
    expect(ids(theirs).filter((id) => ids(data).includes(id))).toEqual([]);
    for (const tab of TABS) {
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
    for (const tab of TABS) {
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

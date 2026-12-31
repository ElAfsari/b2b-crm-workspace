import { beforeEach, describe, expect, it } from "vitest";
import { analyse, create, remind, remove, reset, review, update, workspace, type Db } from "./crm";
import { openLocal } from "./db";

let db: Db;
let data: Awaited<ReturnType<typeof workspace>>;
const MISSING = "00000000-0000-4000-8000-000000000000";

beforeEach(async () => {
  if (db) await reset(db);
  else db = await openLocal();
  data = await workspace(db);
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
  expect(data.accounts[0]).not.toHaveProperty("createdAt");
});

describe("records", () => {
  it("adds a trimmed record at the top", async () => {
    const created = await create(db, "accounts", { name: "  Acme ", region: "Spain", id: MISSING, extra: 1 });
    expect(created).toEqual({ id: expect.any(String), name: "Acme", region: "Spain" });
    expect(created.id).not.toBe(MISSING);
    expect((await workspace(db)).accounts[0]).toEqual(created);
  });

  it("changes only the fields sent", async () => {
    const before = data.tasks[0];
    expect(await update(db, "tasks", before.id, { status: "Completed" })).toEqual({ ...before, status: "Completed" });
    await expect(update(db, "tasks", before.id, { nope: 1 })).rejects.toThrow("Nothing to change");
  });

  it("rejects bad values", async () => {
    await expect(create(db, "accounts", { name: " ", region: "x" })).rejects.toThrow("Company name is required");
    await expect(create(db, "accounts", { name: "x".repeat(121), region: "x" })).rejects.toThrow("at most 120");
    await expect(create(db, "tasks", task({ due: "2027-02-30" }))).rejects.toThrow("valid date");
    await expect(create(db, "tasks", task({ status: "Nope" }))).rejects.toThrow("Status must be one of");
    await expect(create(db, "tasks", task({ account: "a1" }))).rejects.toThrow("Select a valid account");
    await expect(create(db, "tasks", task({ account: MISSING }))).rejects.toThrow("Select a valid account");
  });

  it("reports missing records", async () => {
    await expect(update(db, "accounts", MISSING, { name: "x" })).rejects.toMatchObject({ status: 404 });
    await expect(remove(db, "tasks", "not-an-id")).rejects.toMatchObject({ status: 404 });
  });

  it("protects accounts that still have records", async () => {
    await expect(remove(db, "accounts", data.accounts[0].id)).rejects.toMatchObject({ status: 409 });
    const { id } = await create(db, "accounts", { name: "Empty", region: "x" });
    await remove(db, "accounts", id as string);
    expect((await workspace(db)).accounts).toHaveLength(6);
  });
});

describe("conversations", () => {
  const message = "Our delivery is delayed. Urgent update please!";

  it("creates a linked task and an activity, and keeps the task when deleted", async () => {
    const conversation = await analyse(db, { account: data.accounts[0].id, message, today: "2027-01-10" });
    expect(conversation).toMatchObject({ topic: "Delivery", priority: "High", status: "Needs review" });
    const after = await workspace(db);
    expect(after.tasks[0]).toMatchObject({ title: "Review: Delivery", due: "2027-01-10", conversation: conversation.id });
    expect(after.activities[0].type).toBe("Agent");

    await remove(db, "conversations", conversation.id);
    expect((await workspace(db)).tasks[0]).toMatchObject({ title: "Review: Delivery", conversation: null });
  });

  it("saves nothing when the account does not exist", async () => {
    await expect(analyse(db, { account: MISSING, message })).rejects.toThrow("Select a valid account");
    expect(await workspace(db)).toEqual(data);
  });

  it("saves the reviewed draft", async () => {
    const { id } = await analyse(db, { account: data.accounts[0].id, message });
    expect(await review(db, id, { draft: "Edited" })).toMatchObject({ draft: "Edited", status: "Reviewed" });
  });
});

it("logs one reminder per due task per day", async () => {
  await create(db, "tasks", task({ due: "2020-01-01" }));
  const { count } = await remind(db, { today: "2020-01-01" });
  expect(count).toBe(1);
  expect((await workspace(db)).activities[0].note).toBe("Reminder: Call is due today");
  expect(await remind(db, { today: "2020-01-01" })).toEqual({ count: 0 });
  expect(await remind(db, { today: "2020-01-02" })).toEqual({ count: 1 });
});

import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaults, microUsd, type Level } from "../crm/operations";
import { createKey, findAgent, type Agent } from "./agents";
import { create, list, remove, reset, type Db } from "./crm";
import { openLocal } from "./db";
import { agentOrUser } from "./http";
import { serveMcp } from "./mcp";
import { addSamples, change, hub, report } from "./operations";
import { aiKeys, aiPolicies, aiProposals, aiRuns, deals, users } from "./schema";

const shared = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("./db", async (original) => ({ ...(await original<object>()), getDb: async () => shared.db }));
vi.mock("./auth", () => ({ getUser: async () => null }));

let db: Db;
let account: string;
const ME = "me";
const OTHER = "other";
const due = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

beforeEach(async () => {
  if (!db) {
    shared.db = db = await openLocal();
    await db.insert(users).values([ME, OTHER].map((id) => ({ id, name: id, email: `${id}@example.test` })));
    await reset(db, OTHER);
  }
  await reset(db, ME);
  for (const table of [aiKeys, aiRuns, aiPolicies, aiProposals]) await db.delete(table);
  account = (await list(db, ME, "accounts"))[0].id as string;
}, 30_000);

const agent = async (level: Level) => (await findAgent(db, await createKey(db, ME, { name: "Bot", level })))!;

async function rpc(caller: Agent | undefined, method: string, params: object = {}) {
  const request = new Request("http://localhost/api/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return (await (await serveMcp(request, db, ME, caller)).json()).result;
}
const tools = async (caller?: Agent) => (await rpc(caller, "tools/list")).tools.map(({ name }: { name: string }) => name);
async function call(caller: Agent, name: string, args: object = {}) {
  const { content, isError } = await rpc(caller, "tools/call", { name, arguments: args });
  return isError ? { error: content[0].text } : JSON.parse(content[0].text);
}
const task = (changes: object = {}) => ({ account_id: account, title: "Call", due, priority: "High", reason: "Late.", ...changes });
const myTasks = async () => (await list(db, ME, "tasks")).length;

describe("agent keys", () => {
  it("identify their agent until they are revoked, and are stored as a hash", async () => {
    const { key, keys } = (await change(db, ME, { action: "createKey", name: "Bot", level: "Human only" })) as Awaited<ReturnType<typeof hub>> & { key: string };
    const request = new Request("http://localhost/api/mcp", { headers: { authorization: `Bearer ${key}` } });
    expect(await agentOrUser(request)).toMatchObject({ id: ME, agent: { name: "Bot", level: "Human only" } });
    expect(JSON.stringify(await db.select().from(aiKeys))).not.toContain(key);
    expect(JSON.stringify(await hub(db, ME))).not.toContain("hash");

    await change(db, OTHER, { action: "revokeKey", id: keys[0].id });
    expect(await agentOrUser(request)).not.toBeNull();
    await change(db, ME, { action: "revokeKey", id: keys[0].id });
    expect(await agentOrUser(request)).toBeNull();
  });

  it("need a known access level", async () => {
    await expect(createKey(db, ME, { name: "Bot", level: "Admin" })).rejects.toThrow("Access level");
  });
});

describe("access levels", () => {
  it("decide which tools an agent sees", async () => {
    expect(await tools()).toEqual(["operations_report"]);
    const reading = ["operations_report", "list_open_deals", "account_history", "record_run"];
    expect(await tools(await agent("Human only"))).toEqual(reading);
    expect(await tools(await agent("Human in the loop"))).toEqual([...reading, "propose_task"]);
  });

  it("hold a proposal until a person approves it, once", async () => {
    const bot = await agent("Human in the loop");
    const before = await myTasks();
    expect(await call(bot, "propose_task", task())).toMatchObject({ status: "Pending" });
    expect(await call(bot, "propose_task", task())).toMatchObject({ note: expect.stringContaining("before") });
    expect(await myTasks()).toBe(before);

    const [{ id }] = (await hub(db, ME)).proposals;
    await expect(change(db, OTHER, { action: "decide", id, approve: true })).rejects.toMatchObject({ status: 409 });
    expect((await change(db, ME, { action: "decide", id, approve: true })).proposals).toMatchObject([{ status: "Approved" }]);
    await expect(change(db, ME, { action: "decide", id, approve: true })).rejects.toMatchObject({ status: 409 });
    expect(await myTasks()).toBe(before + 1);
  });

  it("add no task when a person rejects it", async () => {
    const before = await myTasks();
    await call(await agent("Human in the loop"), "propose_task", task());
    await change(db, ME, { action: "decide", id: (await hub(db, ME)).proposals[0].id, approve: false });
    expect(await myTasks()).toBe(before);
  });

  it("let an autonomous agent add a task, which is logged", async () => {
    const before = await myTasks();
    expect(await call(await agent("Autonomous"), "propose_task", task())).toMatchObject({ status: "Automatic" });
    expect(await myTasks()).toBe(before + 1);
    expect((await hub(db, ME)).proposals).toMatchObject([{ agent: "Bot", status: "Automatic" }]);
  });
});

describe("an agent", () => {
  it("cannot reach another user's account", async () => {
    const bot = await agent("Autonomous");
    const theirs = (await list(db, OTHER, "accounts"))[0].id;
    expect(await call(bot, "account_history", { account_id: theirs })).toEqual({ error: "Select a valid account" });
    expect(await call(bot, "propose_task", task({ account_id: theirs }))).toEqual({ error: "Select a valid account" });
  });

  it("gets no customer records from a restricted workspace", async () => {
    await change(db, ME, { ...defaults, classification: "Restricted" });
    const bot = await agent("Human in the loop");
    for (const [name, args] of [["list_open_deals", {}], ["account_history", { account_id: account }]] as const) {
      expect((await call(bot, name, args)).error).toContain("Restricted");
    }
  });

  it("sees overdue deals, without closed ones or contacts' email addresses", async () => {
    await db.update(deals).set({ close: "2020-01-01" }).where(and(eq(deals.userId, ME), eq(deals.stage, "Lead")));
    const bot = await agent("Human only");
    const { deals: open } = await call(bot, "list_open_deals");
    expect(open[0].days_overdue).toBeGreaterThan(2000);
    expect(open.map(({ stage }: { stage: string }) => stage)).not.toContain("Won");
    expect(JSON.stringify(await call(bot, "account_history", { account_id: account }))).not.toContain("@");
  });

  it("is told about bad input", async () => {
    const bot = await agent("Human in the loop");
    expect(await call(bot, "propose_task", task({ due: "2020-01-01" }))).toEqual({ error: "The due date has passed" });
    expect((await call(bot, "propose_task", task({ title: " " }))).error).toContain("required");
  });

  it("adds its runs to the month's cost", async () => {
    const bot = await agent("Human only");
    await call(bot, "record_run", { model: "claude-opus-5-6", input_tokens: 10_000, output_tokens: 1000 });
    await call(bot, "record_run", { model: "", input_tokens: 0, output_tokens: 0 });
    expect(await report(db, ME)).toMatchObject({ spend: 0.06, runs: 2, claude: 1 });
  });
});

it("prices each model, and unknown ones as the dearest", () => {
  const million = (model: string) => [microUsd(model, 1e6, 0) / 1e6, microUsd(model, 0, 1e6) / 1e6];
  expect(million("claude-opus-5-6")).toEqual([4, 20]);
  expect(million("claude-opus-4-8")).toEqual([5, 25]);
  expect(million("something-new")).toEqual([10, 50]);
});

it("gives a demo sample runs and proposals, labelled as such", async () => {
  await db.insert(users).values({ id: "demo", name: "Demo", email: "demo@example.test", isAnonymous: true });
  await reset(db, "demo");
  await addSamples(db, "demo");
  const data = await hub(db, "demo");
  expect(data).toMatchObject({ sample: true, alert: "Within budget" });
  expect(data.agents.every(({ runs, cost }) => runs > 0 && cost > 0)).toBe(true);
  expect(data.proposals.map(({ status }) => status)).toEqual(["Pending", "Pending"]);
  expect((await hub(db, ME)).sample).toBe(false);
});

it("lets an account with proposals be deleted", async () => {
  const { id } = (await create(db, ME, "accounts", { name: "New", region: "Spain" })) as { id: string };
  await call(await agent("Human in the loop"), "propose_task", task({ account_id: id }));
  await remove(db, ME, "accounts", id);
  expect((await hub(db, ME)).proposals).toEqual([]);
});

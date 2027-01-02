import { defaults, ids } from "../crm/operations";
import { change, report } from "./operations";
import { serveMcp } from "./mcp";
import { aiRuns, aiPolicies, aiBaselines } from "./schema";
import Anthropic from "@anthropic-ai/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { accountSummary, DAILY_LIMIT, emailDraft, noteTasks } from "./assistant";
import { askClaude } from "./claude";
import { analyse, list, reset, workspace, type Db } from "./crm";
import { openLocal } from "./db";
import { aiUsage, users } from "./schema";

vi.mock("./claude", async (original) => ({ ...(await original<object>()), askClaude: vi.fn() }));
const ask = vi.mocked(askClaude);
const claudeSays = (answer: object) => ask.mockResolvedValue({ answer, model: "claude-test" });

let db: Db;
let account: string;
const ME = "me";
const today = "2027-01-10";

beforeEach(async () => {
  if (!db) {
    db = await openLocal();
    await db.insert(users).values([ME, "other"].map((id) => ({ id, name: id, email: `${id}@example.test` })));
    await reset(db, "other");
  }
  await reset(db, ME);
  await db.delete(aiUsage);
  await db.delete(aiRuns);
  await db.delete(aiPolicies);
  await db.delete(aiBaselines);
  account = (await list(db, ME, "accounts"))[0].id;
  ask.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
}, 30_000);

const prompt = () => ask.mock.calls[0][0].prompt;
const step = { title: "Call Alex", due: "2027-01-12", priority: "High", reason: "Quiet." };

describe("Claude's answers", () => {
  it("are returned without changing any record", async () => {
    const before = await workspace(db, ME);
    claudeSays({ summary: "Fine.", nextSteps: [step, { ...step, due: "2026-01-01" }, step, step] });
    const result = await accountSummary(db, ME, { account, today });
    expect(result).toMatchObject({ summary: "Fine.", engine: "Claude (claude-test)" });
    expect(result.nextSteps.map(({ due }) => due)).toEqual(["2027-01-12", today, "2027-01-12"]);

    claudeSays({ tasks: [step] });
    expect((await noteTasks(db, ME, { account, today, note: "Call Alex" })).tasks).toEqual([step]);
    expect(await workspace(db, ME)).toEqual(before);
  });

  it("become the conversation, its task and its activity", async () => {
    claudeSays({ topic: "Billing", priority: "Medium", escalation: true, draft: "Bonjour", reason: "Money." });
    const saved = await analyse(db, ME, { account, today, message: "Facture ?" });
    expect(saved).toMatchObject({ draft: "Bonjour", status: "Needs review", engine: "Claude (claude-test)" });
    expect((await workspace(db, ME)).tasks[0]).toMatchObject({ title: "Review: Billing", due: "2027-01-11" });
  });
});

describe("what Claude sees", () => {
  it("is this account only, without email addresses or ids", async () => {
    claudeSays({ subject: "s", body: "b" });
    const contact = (await list(db, ME, "contacts"))[0].id as string;
    await emailDraft(db, ME, { account, contact, today, purpose: "Say hello" });
    expect(JSON.parse(prompt())).toMatchObject({
      today: "Sunday 2027-01-10",
      account: { name: "Maison Atlas" },
      recipient: "Alex Martin",
      purpose: "Say hello",
    });
    expect(prompt()).not.toMatch(/@example|Northstar|partnership/);
    expect(prompt()).not.toContain(account);
  });

  it("never includes another user's account or contact", async () => {
    const theirs = (await list(db, "other", "accounts"))[0].id;
    const contact = (await list(db, "other", "contacts"))[0].id;
    const body = { account: theirs, today, purpose: "x", note: "x", message: "x" };
    for (const tool of [accountSummary, emailDraft, noteTasks, analyse]) {
      await expect(tool(db, ME, body)).rejects.toThrow("Select a valid account");
    }
    await expect(emailDraft(db, ME, { ...body, account, contact })).rejects.toThrow("Select a valid contact");
    expect(ask).not.toHaveBeenCalled();
  });
});

describe("the rules answer", () => {
  it("when Claude is not connected, which uses up nothing", async () => {
    ask.mockRejectedValue(new Anthropic.CredentialsError("none"));
    for (let i = 0; i < 2; i++) {
      const { engine } = await emailDraft(db, ME, { account, purpose: "x" });
      expect(engine).toBe("Rules (Claude is not connected)");
    }
    expect(await db.select().from(aiUsage)).toMatchObject([{ count: 0 }]);
  });

  it("in a demo, whether or not Claude is connected", async () => {
    await db.insert(users).values({ id: "demo", name: "d", email: "d@example.test", isAnonymous: true });
    await reset(db, "demo");
    const body = { account: (await list(db, "demo", "accounts"))[0].id, today, message: "Hi", note: "Call", purpose: "x" };
    for (const tool of [accountSummary, emailDraft, noteTasks, analyse]) {
      expect(await tool(db, "demo", body)).toMatchObject({ engine: "Rules (demo)" });
    }
    expect(ask).not.toHaveBeenCalled();
  });

  it("when Claude fails", async () => {
    ask.mockRejectedValue(new Error("overloaded"));
    const saved = await analyse(db, ME, { account, message: "Urgent: delivery is late" });
    expect(saved).toMatchObject({ topic: "Delivery", priority: "High", engine: "Rules (Claude is unavailable)" });
  });

  it("after the daily limit, even for questions sent together", async () => {
    claudeSays({ subject: "s", body: "b" });
    await emailDraft(db, ME, { account, purpose: "x" });
    await db.update(aiUsage).set({ count: DAILY_LIMIT - 1 });
    const results = await Promise.all([1, 2, 3].map(() => emailDraft(db, ME, { account, purpose: "x" })));
    expect(results.filter(({ engine }) => engine === "Rules (daily AI limit reached)")).toHaveLength(2);
    expect(ask).toHaveBeenCalledTimes(2);
  });
});

it("rejects bad input", async () => {
  await expect(emailDraft(db, ME, { account })).rejects.toThrow("Purpose is required");
  await expect(noteTasks(db, ME, { account, note: "x".repeat(5001) })).rejects.toThrow("at most 5000");
});

describe("Operations Hub", () => {
  it("meters Claude, alerts at both thresholds and isolates settings and counts", async () => {
    ask.mockResolvedValue({ answer: { summary: "OK", nextSteps: [] }, model: "claude-opus-5-6", input: 1000, output: 3000 });
    await change(db, ME, { ...defaults, budget: 0.08 });
    await accountSummary(db, ME, { account, today });
    expect(await report(db, ME)).toMatchObject({ spend: 0.064, alert: "80% warning", claude: 1 });
    expect(await change(db, ME, { ...defaults, budget: 0.06 })).toMatchObject({ alert: "Budget reached" });
    expect(await report(db, "other")).toMatchObject({ policy: defaults, runs: 0 });
    await expect(change(db, ME, { ...defaults, budget: -1 })).rejects.toThrow();
  });

  it("routes local skills and restricted workspaces through rules before taking quota", async () => {
    await change(db, ME, { ...defaults, local: ["summary"] });
    await accountSummary(db, ME, { account, today });
    await change(db, ME, { ...defaults, classification: "Restricted", reviewAll: true });
    const result = await analyse(db, ME, { account, today, message: "Thanks for your help!" });
    expect(result.status).toBe("Needs review");
    expect(ask).not.toHaveBeenCalled();
    expect(await db.select().from(aiUsage)).toHaveLength(0);
    const data = await report(db, ME);
    expect(data.agents.map(a => a.skill)).toEqual([...ids, "followups"]);
    expect(data.agents.filter(a => a.runs).map(a => a.skill)).toEqual(["summary", "triage"]);
    expect(data.claude).toBe(0);
  });

  it("freezes an immutable snapshot across subsequent CRM activity", async () => {
    const frozen = await change(db, ME, { action: "freeze" });
    await analyse(db, ME, { account, today, message: "Please call me tomorrow" });
    const current = await report(db, ME);
    expect(current.metrics.tasks).toBe(frozen.metrics.tasks + 1);
    expect(current.baseline?.metrics).toEqual(frozen.metrics);
    await expect(change(db, ME, { action: "freeze" })).rejects.toMatchObject({ status: 409 });
  });

  it("serves only aggregate reporting over MCP", async () => {
    async function rpc(method: string, params: object) {
      const response = await serveMcp(new Request("http://localhost/api/mcp", {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      }), db, ME);
      return (await response.json()).result;
    }
    expect((await rpc("tools/list", {})).tools.map((t: {name: string}) => t.name)).toEqual(["operations_report"]);
    const data = JSON.parse((await rpc("tools/call", { name: "operations_report" })).content[0].text);
    expect(data.metrics).toEqual((await report(db, ME)).metrics);
    expect(data).not.toHaveProperty("policy");
    expect(JSON.stringify(data)).not.toContain(account);
  });
});

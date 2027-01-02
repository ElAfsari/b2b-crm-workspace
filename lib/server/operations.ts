import { and, count, eq, gte, notInArray, sql } from "drizzle-orm";
import { defaults, ids, microUsd, policySchema, type Skill } from "../crm/operations";
import type { Db } from "./crm";
import { aiBaselines, aiPolicies, aiProposals, aiRuns, conversations, deals, tasks, users } from "./schema";
import { createKey, decide, keys, proposals, revokeKey } from "./agents";
import { CrmError } from "./validate";

export async function policyFor(db: Db, userId: string) {
  const [row] = await db.select().from(aiPolicies).where(eq(aiPolicies.userId, userId));
  return row?.policy ?? defaults;
}

export async function isDemo(db: Db, userId: string): Promise<boolean> {
  const [user] = await db.select({ demo: users.isAnonymous }).from(users).where(eq(users.id, userId));
  return user?.demo ?? true;
}

/** Logs one answer. The model is empty when the rules answered, which costs nothing. */
export async function recordRun(db: Db, userId: string, skill: Skill, engine: string, model = "", input = 0, output = 0) {
  await db.insert(aiRuns).values({ userId, skill, engine, input, output, microUsd: model ? microUsd(model, input, output) : 0 });
}

const SAMPLE_RUNS: [skill: Skill, claude: number, rules: number, input: number, output: number][] = [
  ["summary", 14, 2, 2100, 420],
  ["email", 11, 1, 1900, 380],
  ["tasks", 6, 3, 1700, 310],
  ["triage", 19, 5, 1800, 350],
  ["followups", 4, 1, 9200, 1600],
];

/** Gives a demo visitor an AI history to look at. The hub labels it as sample data. */
export async function addSamples(db: Db, userId: string) {
  const model = "claude-opus-5-6";
  await db.insert(aiRuns).values(SAMPLE_RUNS.flatMap(([skill, claude, rules, input, output]) => [
    ...Array.from({ length: claude }, () => ({
      userId, skill, engine: `Claude (${model})`, input, output, microUsd: microUsd(model, input, output),
    })),
    ...Array.from({ length: rules }, () => ({ userId, skill, engine: "Rules (sample)", input: 0, output: 0, microUsd: 0 })),
  ]));
  const [first, second] = await db.select().from(deals)
    .where(and(eq(deals.userId, userId), notInArray(deals.stage, ["Won", "Lost"]))).orderBy(deals.close).limit(2);
  const due = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  await db.insert(aiProposals).values([
    { deal: first, priority: "High" as const, title: "Confirm the next step for", reason: "This open deal closes soonest." },
    { deal: second, priority: "Medium" as const, title: "Check in about", reason: "This is one of the next open deals to close." },
  ].map(({ deal, priority, title, reason }) => ({
    userId, account: deal.account, agent: "Deal follow-up agent (sample)", title: `${title} "${deal.title}"`, due, priority, reason,
  })));
}

async function metrics(db: Db, userId: string) {
  const [row] = await db.select({
    tasks: count(),
    completed: count(sql`case when ${tasks.status} = 'Completed' then 1 end`),
    conversations: db.$count(conversations, eq(conversations.userId, userId)),
    reviewed: db.$count(conversations, and(eq(conversations.userId, userId), eq(conversations.status, "Reviewed"))),
  }).from(tasks).where(eq(tasks.userId, userId));
  return row;
}

export async function report(db: Db, userId: string) {
  const month = new Date().toISOString().slice(0, 7);
  const sum = (field: typeof aiRuns.input | typeof aiRuns.output | typeof aiRuns.microUsd) => sql`sum(${field})`.mapWith(Number);
  const rows = await db.select({
    skill: aiRuns.skill, runs: count(),
    claude: count(sql`case when ${aiRuns.engine} like 'Claude (%)' then 1 end`),
    input: sum(aiRuns.input), output: sum(aiRuns.output), cost: sum(aiRuns.microUsd),
  }).from(aiRuns).where(and(eq(aiRuns.userId, userId), gte(aiRuns.createdAt, new Date(month + "-01T00:00:00Z"))))
    .groupBy(aiRuns.skill);
  const agents = [...ids, "followups" as const].map(skill => rows.find(r => r.skill === skill) ??
    { skill, runs: 0, claude: 0, input: 0, output: 0, cost: 0 });
  const total = (key: "runs" | "claude" | "cost") => agents.reduce((n, a) => n + a[key], 0);
  const spend = total("cost") / 1e6;
  const policy = await policyFor(db, userId);
  const alert = spend >= policy.budget ? "Budget reached" : total("cost") >= Math.round(policy.budget * 800000) ? "80% warning" : "Within budget";
  const [baseline] = await db.select({ metrics: aiBaselines.metrics, at: aiBaselines.createdAt })
    .from(aiBaselines).where(eq(aiBaselines.userId, userId));
  return { month, sample: await isDemo(db, userId), agents, runs: total("runs"), claude: total("claude"), spend, policy, alert,
    metrics: await metrics(db, userId), baseline: baseline ? { ...baseline, at: baseline.at.toISOString() } : null };
}

/** The report with what only the signed-in user may see. */
export async function hub(db: Db, userId: string) {
  const [data, agentKeys, proposed] = await Promise.all([report(db, userId), keys(db, userId), proposals(db, userId)]);
  return { ...data, keys: agentKeys, proposals: proposed };
}

export async function change(db: Db, userId: string, body: Record<string, unknown>) {
  if (body.action === "createKey") {
    const key = await createKey(db, userId, body);
    return { ...(await hub(db, userId)), key };
  }
  if (body.action === "revokeKey") await revokeKey(db, userId, body.id);
  else if (body.action === "decide") await decide(db, userId, body.id, body.approve);
  else if (body.action === "freeze") {
    const inserted = await db.insert(aiBaselines).values({ userId, metrics: await metrics(db, userId) })
      .onConflictDoNothing().returning();
    if (!inserted.length) throw new CrmError("Baseline already frozen", 409);
  } else {
    const parsed = policySchema.safeParse(body);
    if (!parsed.success) throw new CrmError("Invalid operations settings");
    await db.insert(aiPolicies).values({ userId, policy: parsed.data })
      .onConflictDoUpdate({ target: aiPolicies.userId, set: { policy: parsed.data } });
  }
  return hub(db, userId);
}

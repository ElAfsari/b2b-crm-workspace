import { and, count, eq, gte, sql } from "drizzle-orm";
import { defaults, ids, policySchema, type Skill } from "../crm/operations";
import type { Db } from "./crm";
import { aiBaselines, aiPolicies, aiRuns, conversations, tasks } from "./schema";
import { CrmError } from "./validate";

export async function policyFor(db: Db, userId: string) {
  const [row] = await db.select().from(aiPolicies).where(eq(aiPolicies.userId, userId));
  return row?.policy ?? defaults;
}

// Illustrative USD per million tokens, stored as microdollars per run.
export async function recordRun(db: Db, userId: string, skill: Skill, engine: string, input = 0, output = 0) {
  await db.insert(aiRuns).values({ userId, skill, engine, input, output, microUsd: input * 5 + output * 25 });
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
  const agents = ids.map(skill => rows.find(r => r.skill === skill) ??
    { skill, runs: 0, claude: 0, input: 0, output: 0, cost: 0 });
  const total = (key: "runs" | "claude" | "cost") => agents.reduce((n, a) => n + a[key], 0);
  const spend = total("cost") / 1e6;
  const policy = await policyFor(db, userId);
  const alert = spend >= policy.budget ? "Budget reached" : total("cost") >= Math.round(policy.budget * 800000) ? "80% warning" : "Within budget";
  const [baseline] = await db.select({ metrics: aiBaselines.metrics, at: aiBaselines.createdAt })
    .from(aiBaselines).where(eq(aiBaselines.userId, userId));
  return { month, agents, runs: total("runs"), claude: total("claude"), spend, policy, alert,
    metrics: await metrics(db, userId), baseline: baseline ? { ...baseline, at: baseline.at.toISOString() } : null };
}

export async function change(db: Db, userId: string, body: Record<string, unknown>) {
  if (body.action === "freeze") {
    const inserted = await db.insert(aiBaselines).values({ userId, metrics: await metrics(db, userId) })
      .onConflictDoNothing().returning();
    if (!inserted.length) throw new CrmError("Baseline already frozen", 409);
  } else {
    const parsed = policySchema.safeParse(body);
    if (!parsed.success) throw new CrmError("Invalid operations settings");
    await db.insert(aiPolicies).values({ userId, policy: parsed.data })
      .onConflictDoUpdate({ target: aiPolicies.userId, set: { policy: parsed.data } });
  }
  return report(db, userId);
}

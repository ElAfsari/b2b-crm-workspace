import { createHash, randomBytes } from "node:crypto";
import { and, count, desc, eq, notInArray, sql } from "drizzle-orm";
import { create, type Db } from "./crm";
import { accounts, activities, aiKeys, aiProposals, deals, tasks } from "./schema";
import { CrmError, isId, keyLevel, keyName, newRecord, reason as checkReason, type Body } from "./validate";

// Outside agents, such as the one in agent/, reach the CRM through /api/mcp with
// a key. The key's access level is enforced here, whatever the agent decides.

const MAX_KEYS = 10;
const MAX_PENDING = 50;

const hashOf = (key: string) => createHash("sha256").update(key).digest("hex");

export type Agent = Pick<typeof aiKeys.$inferSelect, "id" | "userId" | "name" | "level">;

export async function findAgent(db: Db, key: string): Promise<Agent | null> {
  const [agent] = await db
    .update(aiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(aiKeys.hash, hashOf(key)))
    .returning({ id: aiKeys.id, userId: aiKeys.userId, name: aiKeys.name, level: aiKeys.level });
  return agent ?? null;
}

/** Returns the new key, which cannot be shown again. */
export async function createKey(db: Db, userId: string, body: Body): Promise<string> {
  const values = { name: keyName(body.name), level: keyLevel(body.level) };
  if ((await db.$count(aiKeys, eq(aiKeys.userId, userId))) >= MAX_KEYS) {
    throw new CrmError(`You can have at most ${MAX_KEYS} keys. Revoke one first`);
  }
  const key = `crm_${randomBytes(32).toString("base64url")}`;
  await db.insert(aiKeys).values({ ...values, userId, hash: hashOf(key) });
  return key;
}

export async function revokeKey(db: Db, userId: string, id: unknown) {
  if (isId(id)) await db.delete(aiKeys).where(and(eq(aiKeys.id, id), eq(aiKeys.userId, userId)));
}

export const keys = (db: Db, userId: string) =>
  db
    .select({
      id: aiKeys.id,
      name: aiKeys.name,
      level: aiKeys.level,
      createdAt: aiKeys.createdAt,
      lastUsedAt: aiKeys.lastUsedAt,
    })
    .from(aiKeys)
    .where(eq(aiKeys.userId, userId))
    .orderBy(desc(aiKeys.createdAt));

/** The latest proposals, those that wait for a decision first. */
export const proposals = (db: Db, userId: string) =>
  db
    .select({
      id: aiProposals.id,
      account: accounts.name,
      agent: aiProposals.agent,
      title: aiProposals.title,
      due: aiProposals.due,
      priority: aiProposals.priority,
      reason: aiProposals.reason,
      status: aiProposals.status,
    })
    .from(aiProposals)
    .innerJoin(accounts, eq(accounts.id, aiProposals.account))
    .where(eq(aiProposals.userId, userId))
    .orderBy(sql`${aiProposals.status} <> 'Pending'`, desc(aiProposals.createdAt))
    .limit(MAX_PENDING + 10);

/** Open deals, the earliest close date first, with what an agent needs to judge them. */
export async function openDeals(db: Db, userId: string, today: string) {
  const own = (table: typeof activities | typeof tasks | typeof aiProposals) => eq(table.userId, userId);
  const [open, lastContact, work, waiting] = await Promise.all([
    db
      .select({
        account_id: deals.account,
        account: accounts.name,
        title: deals.title,
        value_eur: deals.value,
        stage: deals.stage,
        close_date: deals.close,
      })
      .from(deals)
      .innerJoin(accounts, eq(accounts.id, deals.account))
      .where(and(eq(deals.userId, userId), notInArray(deals.stage, ["Won", "Lost"])))
      .orderBy(deals.close)
      .limit(100),
    db
      .select({ account: activities.account, at: sql<string>`max(${activities.date})` })
      .from(activities)
      .where(own(activities))
      .groupBy(activities.account),
    db
      .select({ account: tasks.account, title: tasks.title })
      .from(tasks)
      .where(and(own(tasks), sql`${tasks.status} <> 'Completed'`)),
    db
      .select({ account: aiProposals.account, title: aiProposals.title })
      .from(aiProposals)
      .where(and(own(aiProposals), eq(aiProposals.status, "Pending"))),
  ]);
  const titles = (rows: typeof work, account: string) => rows.filter((row) => row.account === account).map(({ title }) => title);
  const days = (from: string) => Math.round((Date.parse(today) - Date.parse(from)) / 86_400_000);
  return open.map((deal) => {
    const last = lastContact.find(({ account }) => account === deal.account_id);
    return {
      ...deal,
      days_overdue: Math.max(0, days(deal.close_date)),
      days_since_contact: last ? Math.max(0, days(new Date(last.at).toISOString().slice(0, 10))) : null,
      unfinished_tasks: titles(work, deal.account_id),
      pending_proposals: titles(waiting, deal.account_id),
    };
  });
}

/** Records a task an agent wants. Only an autonomous agent's task is added right away. */
export async function propose(db: Db, agent: Agent, body: Body) {
  if (agent.level === "Human only") throw new CrmError("This key may only read", 403);
  const task = newRecord("tasks", { ...body, status: "Open" });
  const values = {
    userId: agent.userId,
    agent: agent.name,
    account: task.account as string,
    title: task.title as string,
    due: task.due as string,
    priority: body.priority as "High",
    reason: checkReason(body.reason),
  };
  const automatic = agent.level === "Autonomous";
  return db.transaction(async (tx) => {
    // One proposal at a time per account, so that two calls cannot both add the same one.
    const [owned] = await tx
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(eq(accounts.id, values.account), eq(accounts.userId, agent.userId)))
      .for("update");
    if (!owned) throw new CrmError("Select a valid account");
    const mine = eq(aiProposals.userId, agent.userId);
    const [same] = await tx
      .select({ status: aiProposals.status })
      .from(aiProposals)
      .where(and(mine, eq(aiProposals.account, values.account), eq(aiProposals.title, values.title)))
      .limit(1);
    if (same) return { status: same.status, note: "This task was proposed before. Nothing was added." };
    const [{ waiting }] = await tx
      .select({ waiting: count() })
      .from(aiProposals)
      .where(and(mine, eq(aiProposals.status, "Pending")));
    if (!automatic && waiting >= MAX_PENDING) throw new CrmError("Too many proposals wait for a decision", 429);

    const status = automatic ? "Automatic" : "Pending";
    await tx.insert(aiProposals).values({ ...values, status, decidedAt: automatic ? new Date() : null });
    if (automatic) await create(tx, agent.userId, "tasks", task);
    return { status, note: automatic ? "The task was added." : "A person will approve or reject this." };
  });
}

/** A person's decision. Approving adds the task. */
export async function decide(db: Db, userId: string, id: unknown, approve: unknown) {
  if (!isId(id) || typeof approve !== "boolean") throw new CrmError("Choose a proposal to approve or reject");
  await db.transaction(async (tx) => {
    const [proposal] = await tx
      .update(aiProposals)
      .set({ status: approve ? "Approved" : "Rejected", decidedAt: new Date() })
      .where(and(eq(aiProposals.id, id), eq(aiProposals.userId, userId), eq(aiProposals.status, "Pending")))
      .returning();
    if (!proposal) throw new CrmError("This proposal was already decided", 409);
    if (approve) await create(tx, userId, "tasks", { ...proposal, status: "Open" });
  });
}

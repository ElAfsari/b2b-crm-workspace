import { and, desc, eq, getTableColumns, isNull, lte, ne, or } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT, PgTable } from "drizzle-orm/pg-core";
import { addDays, DAYS_TO_REPLY } from "../crm/logic";
import { createSeed } from "../crm/seed";
import type { Tab } from "../crm/types";
import { analyseMessage } from "./assistant";
import * as schema from "./schema";
import { accounts, activities, contacts, conversations, tasks } from "./schema";
import {
  account as checkAccount,
  callerToday,
  CrmError,
  draft as checkDraft,
  isId,
  message as checkMessage,
  newRecord,
  recordChanges,
  type Body,
} from "./validate";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

// Every function takes the id of the signed-in user and touches only their rows.

const { userId: _a, createdAt: _ac, ...accountColumns } = getTableColumns(accounts);
const { userId: _c, createdAt: _cc, ...contactColumns } = getTableColumns(contacts);
const { userId: _t, createdAt: _tc, ...taskColumns } = getTableColumns(tasks);
const { userId: _v, ...activityColumns } = getTableColumns(activities);
const { userId: _n, ...conversationColumns } = getTableColumns(conversations);

const FOREIGN_KEY_VIOLATION = "23503";

/** Runs a write, turning a broken link to an account into a message for the caller. */
async function linked<T>(write: Promise<T>, error: CrmError): Promise<T> {
  try {
    return await write;
  } catch (cause) {
    // Drizzle wraps the driver's error, except when a transaction rethrows it.
    const { code, cause: inner } = cause as { code?: string; cause?: { code?: string } };
    if ((inner?.code ?? code) === FOREIGN_KEY_VIOLATION) throw error;
    throw cause;
  }
}

const unknownAccount = () => new CrmError("Select a valid account");
const notFound = () => new CrmError("Record not found", 404);

const LISTS = {
  accounts: (db: Db, userId: string) =>
    db.select(accountColumns).from(accounts).where(eq(accounts.userId, userId)).orderBy(desc(accounts.createdAt)),
  contacts: (db: Db, userId: string) =>
    db.select(contactColumns).from(contacts).where(eq(contacts.userId, userId)).orderBy(desc(contacts.createdAt)),
  activities: (db: Db, userId: string) =>
    db.select(activityColumns).from(activities).where(eq(activities.userId, userId)).orderBy(desc(activities.date)),
  tasks: (db: Db, userId: string) =>
    db.select(taskColumns).from(tasks).where(eq(tasks.userId, userId)).orderBy(desc(tasks.createdAt)),
  conversations: (db: Db, userId: string) =>
    db
      .select(conversationColumns)
      .from(conversations)
      .where(eq(conversations.userId, userId))
      .orderBy(desc(conversations.created)),
};

export const list = (db: Db, userId: string, collection: keyof typeof LISTS) => LISTS[collection](db, userId);

export async function workspace(db: Db, userId: string) {
  const [accounts, contacts, activities, tasks, conversations] = await Promise.all([
    LISTS.accounts(db, userId),
    LISTS.contacts(db, userId),
    LISTS.activities(db, userId),
    LISTS.tasks(db, userId),
    LISTS.conversations(db, userId),
  ]);
  return { accounts, contacts, activities, tasks, conversations };
}

// The four record types share their create, update and delete code. The fields
// come from `validate.ts`, which knows what each table accepts.
const TABLES = {
  accounts: { table: accounts as PgTable, id: accounts.id, owner: accounts.userId, columns: accountColumns },
  contacts: { table: contacts as PgTable, id: contacts.id, owner: contacts.userId, columns: contactColumns },
  activities: { table: activities as PgTable, id: activities.id, owner: activities.userId, columns: activityColumns },
  tasks: { table: tasks as PgTable, id: tasks.id, owner: tasks.userId, columns: taskColumns },
  conversations: {
    table: conversations as PgTable,
    id: conversations.id,
    owner: conversations.userId,
    columns: conversationColumns,
  },
};

export async function create(db: Db, userId: string, tab: Tab, body: Body) {
  const { table, columns } = TABLES[tab];
  const [record] = await linked(
    db.insert(table).values({ ...newRecord(tab, body), userId }).returning(columns).execute(),
    unknownAccount(),
  );
  return record;
}

export async function update(db: Db, userId: string, tab: Tab, id: string, body: Body) {
  if (!isId(id)) throw notFound();
  const { table, id: key, owner, columns } = TABLES[tab];
  const [record] = await linked(
    db
      .update(table)
      .set(recordChanges(tab, body))
      .where(and(eq(key, id), eq(owner, userId)))
      .returning(columns)
      .execute(),
    unknownAccount(),
  );
  if (!record) throw notFound();
  return record;
}

export async function remove(db: Db, userId: string, collection: keyof typeof TABLES, id: string) {
  if (!isId(id)) throw notFound();
  const { table, id: key, owner } = TABLES[collection];
  const deleted = await linked(
    db
      .delete(table)
      .where(and(eq(key, id), eq(owner, userId)))
      .returning({ id: key })
      .execute(),
    new CrmError("Delete this account's contacts, activities, tasks and conversations first", 409),
  );
  if (!deleted.length) throw notFound();
}

/** Analyses a message and logs it as a conversation, a follow-up task and an activity. */
export async function analyse(db: Db, userId: string, body: Body) {
  const account = checkAccount(body.account);
  const message = checkMessage(body.message);
  const today = callerToday(body);
  // Before the transaction, which should not stay open while Claude answers.
  const analysis = await analyseMessage(db, userId, account, message, today);
  const { topic, priority, escalation } = analysis;

  const work = db.transaction(async (tx) => {
    const [conversation] = await tx
      .insert(conversations)
      .values({ userId, account, message, ...analysis, status: escalation ? "Needs review" : "Draft ready" })
      .returning(conversationColumns);
    await tx.insert(tasks).values({
      userId,
      account,
      title: `${escalation ? "Review" : "Follow up"}: ${topic}`,
      due: addDays(today, DAYS_TO_REPLY[priority]),
      priority,
      conversation: conversation.id,
    });
    await tx.insert(activities).values({
      userId,
      account,
      type: "Agent",
      note: `Classified ${topic} · ${priority} priority · ${escalation ? "Human review required" : "Draft prepared"}`,
    });
    return conversation;
  });
  return linked(work, unknownAccount());
}

export async function review(db: Db, userId: string, id: string, body: Body) {
  if (!isId(id)) throw notFound();
  const [conversation] = await db
    .update(conversations)
    .set({ draft: checkDraft(body.draft), status: "Reviewed" })
    .where(and(eq(conversations.id, id), eq(conversations.userId, userId)))
    .returning(conversationColumns);
  if (!conversation) throw notFound();
  return conversation;
}

/** Logs one reminder a day for each unfinished task that is due or overdue. */
export async function remind(db: Db, userId: string, body: Body) {
  const today = callerToday(body);
  return db.transaction(async (tx) => {
    const due = await tx
      .update(tasks)
      .set({ reminded: today })
      .where(
        and(
          eq(tasks.userId, userId),
          ne(tasks.status, "Completed"),
          lte(tasks.due, today),
          or(isNull(tasks.reminded), ne(tasks.reminded, today)),
        ),
      )
      .returning();
    if (due.length) {
      await tx.insert(activities).values(
        due.map((task) => ({
          userId,
          account: task.account,
          type: "Follow-up" as const,
          note: `Reminder: ${task.title} is ${task.due < today ? "overdue" : "due today"}`,
        })),
      );
    }
    return { count: due.length };
  });
}

/** Replaces everything the user has with the demo records. */
export async function reset(db: Db, userId: string) {
  const seed = createSeed();
  const ids = new Map(seed.accounts.map((account) => [account.id, crypto.randomUUID()]));
  const now = Date.now();
  // Demo ids become real ones, and lists (newest first) keep the demo's order.
  const row = <T extends { id: string; account?: string }>({ id, account, ...rest }: T, index: number) => ({
    ...rest,
    userId,
    id: ids.get(id) ?? crypto.randomUUID(),
    account: ids.get(account ?? "") ?? "",
    createdAt: new Date(now - index * 1000),
  });

  await db.transaction(async (tx) => {
    for (const table of [tasks, conversations, activities, contacts, accounts]) {
      await tx.delete(table).where(eq(table.userId, userId));
    }
    await tx.insert(accounts).values(seed.accounts.map(row));
    await tx.insert(contacts).values(seed.contacts.map(row));
    await tx.insert(tasks).values(seed.tasks.map(row));
    await tx
      .insert(activities)
      .values(seed.activities.map((activity, index) => ({ ...row(activity, index), date: new Date(activity.date) })));
  });
}

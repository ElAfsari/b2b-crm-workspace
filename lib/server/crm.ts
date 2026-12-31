import { and, desc, eq, getTableColumns, isNull, lte, ne, or } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT, PgTable } from "drizzle-orm/pg-core";
import { classify } from "../crm/classify";
import { addDays } from "../crm/logic";
import { createSeed } from "../crm/seed";
import type { Priority, Tab } from "../crm/types";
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

const { createdAt: _a, ...accountColumns } = getTableColumns(accounts);
const { createdAt: _c, ...contactColumns } = getTableColumns(contacts);
const { createdAt: _t, ...taskColumns } = getTableColumns(tasks);

// Postgres 18 reports a blocked delete as 23001; earlier versions use 23503.
const BROKEN_LINK_CODES = ["23001", "23503"];

/** Runs a write, turning a broken link to an account into a message for the caller. */
async function linked<T>(write: Promise<T>, error: CrmError): Promise<T> {
  try {
    return await write;
  } catch (cause) {
    // Drizzle wraps the driver's error, except when a transaction rethrows it.
    const { code, cause: inner } = cause as { code?: string; cause?: { code?: string } };
    if (BROKEN_LINK_CODES.includes(inner?.code ?? code ?? "")) throw error;
    throw cause;
  }
}

const unknownAccount = () => new CrmError("Select a valid account");
const notFound = () => new CrmError("Record not found", 404);

const LISTS = {
  accounts: (db: Db) => db.select(accountColumns).from(accounts).orderBy(desc(accounts.createdAt)),
  contacts: (db: Db) => db.select(contactColumns).from(contacts).orderBy(desc(contacts.createdAt)),
  activities: (db: Db) => db.select().from(activities).orderBy(desc(activities.date)),
  tasks: (db: Db) => db.select(taskColumns).from(tasks).orderBy(desc(tasks.createdAt)),
  conversations: (db: Db) => db.select().from(conversations).orderBy(desc(conversations.created)),
};

export const list = (db: Db, collection: keyof typeof LISTS) => LISTS[collection](db);

export async function workspace(db: Db) {
  const [accounts, contacts, activities, tasks, conversations] = await Promise.all([
    LISTS.accounts(db),
    LISTS.contacts(db),
    LISTS.activities(db),
    LISTS.tasks(db),
    LISTS.conversations(db),
  ]);
  return { accounts, contacts, activities, tasks, conversations };
}

// The four record types share their create, update and delete code. The fields
// come from `validate.ts`, which knows what each table accepts.
const TABLES = {
  accounts: { table: accounts as PgTable, id: accounts.id, columns: accountColumns },
  contacts: { table: contacts as PgTable, id: contacts.id, columns: contactColumns },
  activities: { table: activities as PgTable, id: activities.id, columns: getTableColumns(activities) },
  tasks: { table: tasks as PgTable, id: tasks.id, columns: taskColumns },
  conversations: { table: conversations as PgTable, id: conversations.id, columns: getTableColumns(conversations) },
};

export async function create(db: Db, tab: Tab, body: Body) {
  const { table, columns } = TABLES[tab];
  const [record] = await linked(
    db.insert(table).values(newRecord(tab, body)).returning(columns).execute(),
    unknownAccount(),
  );
  return record;
}

export async function update(db: Db, tab: Tab, id: string, body: Body) {
  if (!isId(id)) throw notFound();
  const { table, id: key, columns } = TABLES[tab];
  const [record] = await linked(
    db.update(table).set(recordChanges(tab, body)).where(eq(key, id)).returning(columns).execute(),
    unknownAccount(),
  );
  if (!record) throw notFound();
  return record;
}

export async function remove(db: Db, collection: keyof typeof TABLES, id: string) {
  if (!isId(id)) throw notFound();
  const { table, id: key } = TABLES[collection];
  const deleted = await linked(
    db.delete(table).where(eq(key, id)).returning({ id: key }).execute(),
    new CrmError("Delete this account's contacts, activities, tasks and conversations first", 409),
  );
  if (!deleted.length) throw notFound();
}

const DAYS_TO_REPLY: Record<Priority, number> = { High: 0, Medium: 1, Low: 3 };

/** Analyses a message and logs it as a conversation, a follow-up task and an activity. */
export async function analyse(db: Db, body: Body) {
  const account = checkAccount(body.account);
  const message = checkMessage(body.message);
  const today = callerToday(body);
  const analysis = classify(message);
  const { topic, priority, escalation } = analysis;

  const work = db.transaction(async (tx) => {
    const [conversation] = await tx
      .insert(conversations)
      .values({ account, message, ...analysis, status: escalation ? "Needs review" : "Draft ready" })
      .returning();
    await tx.insert(tasks).values({
      account,
      title: `${escalation ? "Review" : "Follow up"}: ${topic}`,
      due: addDays(today, DAYS_TO_REPLY[priority]),
      priority,
      conversation: conversation.id,
    });
    await tx.insert(activities).values({
      account,
      type: "Agent",
      note: `Classified ${topic} · ${priority} priority · ${escalation ? "Human review required" : "Draft prepared"}`,
    });
    return conversation;
  });
  return linked(work, unknownAccount());
}

export async function review(db: Db, id: string, body: Body) {
  if (!isId(id)) throw notFound();
  const [conversation] = await db
    .update(conversations)
    .set({ draft: checkDraft(body.draft), status: "Reviewed" })
    .where(eq(conversations.id, id))
    .returning();
  if (!conversation) throw notFound();
  return conversation;
}

/** Logs one reminder a day for each unfinished task that is due or overdue. */
export async function remind(db: Db, body: Body) {
  const today = callerToday(body);
  return db.transaction(async (tx) => {
    const due = await tx
      .update(tasks)
      .set({ reminded: today })
      .where(
        and(
          ne(tasks.status, "Completed"),
          lte(tasks.due, today),
          or(isNull(tasks.reminded), ne(tasks.reminded, today)),
        ),
      )
      .returning();
    if (due.length) {
      await tx.insert(activities).values(
        due.map((task) => ({
          account: task.account,
          type: "Follow-up" as const,
          note: `Reminder: ${task.title} is ${task.due < today ? "overdue" : "due today"}`,
        })),
      );
    }
    return { count: due.length };
  });
}

/** Replaces everything with the demo records. */
export async function reset(db: Db) {
  const seed = createSeed();
  const ids = new Map(seed.accounts.map((account) => [account.id, crypto.randomUUID()]));
  const now = Date.now();
  // Demo ids become real ones, and lists (newest first) keep the demo's order.
  const row = <T extends { id: string; account?: string }>({ id, account, ...rest }: T, index: number) => ({
    ...rest,
    id: ids.get(id) ?? crypto.randomUUID(),
    account: ids.get(account ?? "") ?? "",
    createdAt: new Date(now - index * 1000),
  });

  await db.transaction(async (tx) => {
    for (const table of [tasks, conversations, activities, contacts, accounts]) await tx.delete(table);
    await tx.insert(accounts).values(seed.accounts.map(row));
    await tx.insert(contacts).values(seed.contacts.map(row));
    await tx.insert(tasks).values(seed.tasks.map(row));
    await tx
      .insert(activities)
      .values(seed.activities.map((activity, index) => ({ ...row(activity, index), date: new Date(activity.date) })));
  });
}

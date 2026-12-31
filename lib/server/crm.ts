import { and, desc, eq, getTableColumns, isNull, lte, ne, or } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT, PgTable } from "drizzle-orm/pg-core";
import { addDays, DAYS_TO_REPLY } from "../crm/logic";
import { CSV_COLUMNS, MAX_IMPORT_ROWS } from "../crm/csv";
import { createSeed } from "../crm/seed";
import type { Tab } from "../crm/types";
import { analyseMessage } from "./assistant";
import * as schema from "./schema";
import { accounts, activities, contacts, conversations, deals, tasks } from "./schema";
import {
  account as checkAccount,
  callerToday,
  CrmError,
  draft as checkDraft,
  isId,
  message as checkMessage,
  newRecord,
  pastMoment,
  recordChanges,
  type Body,
} from "./validate";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

// Every function takes the id of the signed-in user and touches only their rows.

const { userId: _a, createdAt: _ac, ...accountColumns } = getTableColumns(accounts);
const { userId: _c, createdAt: _cc, ...contactColumns } = getTableColumns(contacts);
const { userId: _d, createdAt: _dc, ...dealColumns } = getTableColumns(deals);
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
  deals: (db: Db, userId: string) =>
    db.select(dealColumns).from(deals).where(eq(deals.userId, userId)).orderBy(desc(deals.createdAt)),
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
  const [accounts, contacts, deals, activities, tasks, conversations] = await Promise.all([
    LISTS.accounts(db, userId),
    LISTS.contacts(db, userId),
    LISTS.deals(db, userId),
    LISTS.activities(db, userId),
    LISTS.tasks(db, userId),
    LISTS.conversations(db, userId),
  ]);
  return { accounts, contacts, deals, activities, tasks, conversations };
}

// The record types share their create, update and delete code. The fields
// come from `validate.ts`, which knows what each table accepts.
const TABLES = {
  accounts: { table: accounts as PgTable, id: accounts.id, owner: accounts.userId, columns: accountColumns },
  contacts: { table: contacts as PgTable, id: contacts.id, owner: contacts.userId, columns: contactColumns },
  deals: { table: deals as PgTable, id: deals.id, owner: deals.userId, columns: dealColumns },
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
    new CrmError("Delete this account's contacts, deals, activities, tasks and conversations first", 409),
  );
  if (!deleted.length) throw notFound();
}

const MAX_ERRORS = 8;

/**
 * Adds the rows of a CSV file: all of them, or none if any row has a problem.
 * Rows name their account. Rows equal to an existing record are skipped, so
 * importing a file twice adds nothing.
 */
export async function importRecords(db: Db, userId: string, tab: Tab, body: Body) {
  const rows = body.rows;
  if (!Array.isArray(rows) || !rows.length) throw new CrmError("Send at least one row");
  if (rows.length > MAX_IMPORT_ROWS) throw new CrmError(`Send at most ${MAX_IMPORT_ROWS} rows`);

  return db.transaction(async (tx) => {
    const existing = await LISTS[tab](tx, userId);
    const accountIds = new Map<string, string[]>();
    for (const { id, name } of await LISTS.accounts(tx, userId)) {
      const key = name.toLowerCase();
      accountIds.set(key, [...(accountIds.get(key) ?? []), id]);
    }
    const findAccount = (value: unknown) => {
      const name = typeof value === "string" ? value.trim() : "";
      if (!name) throw new CrmError("Account is required");
      const found = accountIds.get(name.toLowerCase()) ?? [];
      if (!found.length) throw new CrmError(`There is no account named "${name}". Add or import it first`);
      if (found.length > 1) throw new CrmError(`More than one account is named "${name}"`);
      return found[0];
    };

    const read = (row: Body) => {
      const values = { ...row };
      for (const { key, optional } of CSV_COLUMNS[tab]) {
        if (optional && key !== "date") values[key] ||= optional;
      }
      if (tab !== "accounts") values.account = findAccount(row.account);
      return {
        ...newRecord(tab, values),
        ...(tab === "activities" && row.date ? { date: pastMoment(row.date) } : {}),
      };
    };

    const errors: string[] = [];
    const records: ReturnType<typeof read>[] = [];
    rows.forEach((row, index) => {
      if (typeof row !== "object" || row === null) throw new CrmError("Each row must be a JSON object");
      if (!Object.keys(row).length) return; // A blank line in the file.
      try {
        records.push(read(row));
      } catch (error) {
        if (!(error instanceof CrmError)) throw error;
        // Row 1 holds the headings.
        errors.push(`Row ${index + 2}: ${error.message}`);
      }
    });
    if (errors.length) {
      const more = errors.length - MAX_ERRORS;
      throw new CrmError([...errors.slice(0, MAX_ERRORS), ...(more > 0 ? [`And ${more} more`] : [])].join("\n"));
    }

    // Compares the fields a row has, so an activity without a date matches on the others.
    const keyOf = (record: object, fields: string[]) =>
      JSON.stringify(fields.map((field) => (record as Record<string, unknown>)[field]));
    const seen = new Map<string, Set<string>>();
    const added = records.filter((record) => {
      const fields = Object.keys(record).sort();
      const shape = fields.join();
      if (!seen.has(shape)) seen.set(shape, new Set(existing.map((other) => keyOf(other, fields))));
      const keys = seen.get(shape)!;
      const key = keyOf(record, fields);
      return !keys.has(key) && keys.add(key);
    });

    if (added.length) {
      // Lists show the newest first, so this keeps the order of the file.
      const now = Date.now();
      await tx.insert(TABLES[tab].table).values(
        added.map((record, index) => ({
          ...(tab === "activities" ? {} : { createdAt: new Date(now - index) }),
          ...record,
          userId,
        })),
      );
    }
    return { added: added.length, skipped: records.length - added.length };
  });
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
    for (const table of [tasks, conversations, activities, deals, contacts, accounts]) {
      await tx.delete(table).where(eq(table.userId, userId));
    }
    await tx.insert(accounts).values(seed.accounts.map(row));
    await tx.insert(contacts).values(seed.contacts.map(row));
    await tx.insert(deals).values(seed.deals.map(row));
    await tx.insert(tasks).values(seed.tasks.map(row));
    await tx
      .insert(activities)
      .values(seed.activities.map((activity, index) => ({ ...row(activity, index), date: new Date(activity.date) })));
  });
}

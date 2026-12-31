import { sql } from "drizzle-orm";
import { boolean, date, index, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { ACTIVITY_TYPES, CONVERSATION_STATUSES, PRIORITIES, STATUSES } from "../crm/types";

// Row Level Security is on with no policies, so Supabase's public Data API
// cannot read these tables. The app connects as their owner, which bypasses it.

export const taskStatus = pgEnum("task_status", STATUSES);
export const priority = pgEnum("priority", PRIORITIES);
export const activityType = pgEnum("activity_type", ACTIVITY_TYPES);
export const conversationStatus = pgEnum("conversation_status", CONVERSATION_STATUSES);

const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const accountId = () =>
  uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "restrict" });

export const accounts = pgTable("accounts", {
  id: id(),
  name: text("name").notNull(),
  region: text("region").notNull(),
  createdAt: createdAt(),
}).enableRLS();

export const contacts = pgTable(
  "contacts",
  {
    id: id(),
    account: accountId(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("contacts_account_idx").on(table.account)],
).enableRLS();

export const activities = pgTable(
  "activities",
  {
    id: id(),
    account: accountId(),
    type: activityType("type").notNull(),
    note: text("note").notNull(),
    date: timestamp("date", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("activities_account_idx").on(table.account), index("activities_date_idx").on(table.date)],
).enableRLS();

export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    account: accountId(),
    message: text("message").notNull(),
    topic: text("topic").notNull(),
    priority: priority("priority").notNull(),
    escalation: boolean("escalation").notNull(),
    draft: text("draft").notNull(),
    reason: text("reason").notNull(),
    engine: text("engine").notNull(),
    status: conversationStatus("status").notNull(),
    created: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("conversations_account_idx").on(table.account)],
).enableRLS();

export const tasks = pgTable(
  "tasks",
  {
    id: id(),
    account: accountId(),
    title: text("title").notNull(),
    due: date("due", { mode: "string" }).notNull(),
    status: taskStatus("status").notNull().default("Open"),
    priority: priority("priority").notNull().default("Medium"),
    conversation: uuid("conversation_id").references(() => conversations.id, { onDelete: "set null" }),
    reminded: date("reminded_on", { mode: "string" }),
    createdAt: createdAt(),
  },
  (table) => [
    index("tasks_account_idx").on(table.account),
    index("tasks_conversation_idx").on(table.conversation),
    index("tasks_due_idx").on(table.due),
  ],
).enableRLS();

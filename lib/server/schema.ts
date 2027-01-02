import { sql } from "drizzle-orm";
import {
  jsonb,
  bigint,
  boolean,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { PROPOSAL_STATUSES, type Level } from "../crm/operations";
import { ACTIVITY_TYPES, CONVERSATION_STATUSES, PRIORITIES, STAGES, STATUSES } from "../crm/types";

// Row Level Security is on with no policies, so Supabase's public Data API
// cannot read these tables. The app connects as their owner, which bypasses it.

export const taskStatus = pgEnum("task_status", STATUSES);
export const priority = pgEnum("priority", PRIORITIES);
export const dealStage = pgEnum("deal_stage", STAGES);
export const activityType = pgEnum("activity_type", ACTIVITY_TYPES);
export const conversationStatus = pgEnum("conversation_status", CONVERSATION_STATUSES);

const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const moment = (name: string) => timestamp(name, { withTimezone: true });

// Sign-in tables. Better Auth reads and writes these; their property names are
// the field names it expects.

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  /** A demo visitor, who has no email or password. */
  isAnonymous: boolean("is_anonymous").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: moment("updated_at").notNull().defaultNow(),
}).enableRLS();

/** The user a row belongs to. Deleting the user deletes the row. */
const userId = () =>
  text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    token: text("token").notNull().unique(),
    expiresAt: moment("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: moment("updated_at").notNull().defaultNow(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)],
).enableRLS();

/** How a user signs in: here, a password hash. */
export const logins = pgTable(
  "logins",
  {
    id: text("id").primaryKey(),
    userId: userId(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: moment("access_token_expires_at"),
    refreshTokenExpiresAt: moment("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: moment("updated_at").notNull().defaultNow(),
  },
  (table) => [index("logins_user_idx").on(table.userId)],
).enableRLS();

export const verifications = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: moment("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: moment("updated_at").notNull().defaultNow(),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
).enableRLS();

export const rateLimits = pgTable("rate_limits", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
}).enableRLS();

/** Questions sent to Claude per user and day, to limit what one user can cost. */
export const aiUsage = pgTable(
  "ai_usage",
  {
    userId: userId(),
    day: date("day", { mode: "string" }).notNull(),
    count: integer("count").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.day] })],
).enableRLS();

// CRM tables. Every row belongs to one user.

const accountId = () => uuid("account_id").notNull();

/** Links a row to an account of the same user, so records can never cross users. */
const ownAccount = (name: string, table: { account: AnyPgColumn; userId: AnyPgColumn }) =>
  foreignKey({
    name: `${name}_account_fk`,
    columns: [table.account, table.userId],
    foreignColumns: [accounts.id, accounts.userId],
  });

export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    userId: userId(),
    name: text("name").notNull(),
    region: text("region").notNull(),
    createdAt: createdAt(),
  },
  (table) => [unique("accounts_id_user_key").on(table.id, table.userId), index("accounts_user_idx").on(table.userId)],
).enableRLS();

export const contacts = pgTable(
  "contacts",
  {
    id: id(),
    userId: userId(),
    account: accountId(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    ownAccount("contacts", table),
    index("contacts_user_idx").on(table.userId),
    index("contacts_account_idx").on(table.account),
  ],
).enableRLS();

export const deals = pgTable(
  "deals",
  {
    id: id(),
    userId: userId(),
    account: accountId(),
    title: text("title").notNull(),
    /** Whole euros. */
    value: integer("value").notNull(),
    stage: dealStage("stage").notNull().default("Lead"),
    close: date("close_date", { mode: "string" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    ownAccount("deals", table),
    index("deals_user_idx").on(table.userId),
    index("deals_account_idx").on(table.account),
  ],
).enableRLS();

export const activities = pgTable(
  "activities",
  {
    id: id(),
    userId: userId(),
    account: accountId(),
    type: activityType("type").notNull(),
    note: text("note").notNull(),
    date: timestamp("date", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    ownAccount("activities", table),
    index("activities_user_date_idx").on(table.userId, table.date),
    index("activities_account_idx").on(table.account),
  ],
).enableRLS();

export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    userId: userId(),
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
  (table) => [
    ownAccount("conversations", table),
    index("conversations_user_idx").on(table.userId),
    index("conversations_account_idx").on(table.account),
  ],
).enableRLS();

export const tasks = pgTable(
  "tasks",
  {
    id: id(),
    userId: userId(),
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
    ownAccount("tasks", table),
    index("tasks_account_idx").on(table.account),
    index("tasks_conversation_idx").on(table.conversation),
    index("tasks_user_due_idx").on(table.userId, table.due),
  ],
).enableRLS();

export const aiPolicies = pgTable("ai_policies", {
  userId: userId().primaryKey(),
  policy: jsonb("policy").$type<import("../crm/operations").Policy>().notNull(),
}).enableRLS();

export const aiBaselines = pgTable("ai_baselines", {
  userId: userId().primaryKey(),
  createdAt: createdAt(),
  metrics: jsonb("metrics").$type<import("../crm/operations").Metrics>().notNull(),
}).enableRLS();

export const aiRuns = pgTable("ai_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: userId(),
  createdAt: createdAt(),
  skill: text("skill").$type<import("../crm/operations").Skill>().notNull(),
  engine: text("engine").notNull(),
  input: integer("input").notNull(),
  output: integer("output").notNull(),
  microUsd: bigint("micro_usd", { mode: "number" }).notNull(),
}, (t) => [index("ai_runs_user_time").on(t.userId, t.createdAt)]).enableRLS();

/** Keys that outside agents use for /api/mcp. Only a hash is kept. */
export const aiKeys = pgTable("ai_keys", {
  id: id(),
  userId: userId(),
  name: text("name").notNull(),
  level: text("level").$type<Level>().notNull(),
  hash: text("hash").notNull().unique(),
  createdAt: createdAt(),
  lastUsedAt: moment("last_used_at"),
}, (t) => [index("ai_keys_user_idx").on(t.userId)]).enableRLS();

/** Tasks that agents proposed or added, and what a person decided. */
export const aiProposals = pgTable("ai_proposals", {
  id: id(),
  userId: userId(),
  account: accountId(),
  agent: text("agent").notNull(),
  title: text("title").notNull(),
  due: date("due", { mode: "string" }).notNull(),
  priority: priority("priority").notNull(),
  reason: text("reason").notNull(),
  status: text("status").$type<(typeof PROPOSAL_STATUSES)[number]>().notNull().default("Pending"),
  createdAt: createdAt(),
  decidedAt: moment("decided_at"),
}, (t) => [
  // Unlike CRM records, proposals do not keep an account from being deleted.
  ownAccount("ai_proposals", t).onDelete("cascade"),
  index("ai_proposals_user_time").on(t.userId, t.createdAt),
]).enableRLS();

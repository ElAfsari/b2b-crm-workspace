import { addDays, isValidDate, localToday } from "./logic";
import {
  ACTIVITY_TYPES,
  PRIORITIES,
  STATUSES,
  type Activity,
  type Analysis,
  type CrmData,
  type Priority,
  type Status,
  type Tab,
  type Task,
} from "./types";

// Every change to the CRM, as pure functions, so the API can reuse the rules.

/** A problem the user can fix. Its message is shown to them. */
export class CrmError extends Error {}

export type Values = Record<string, string>;

const newId = () => crypto.randomUUID();

function text(value: string | undefined, label: string, max: number): string {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) throw new CrmError(`${label} is required`);
  if (trimmed.length > max) throw new CrmError(`${label} can have at most ${max} characters`);
  return trimmed;
}

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[], label: string): T {
  const match = allowed.find((option) => option === value);
  if (!match) throw new CrmError(`Choose a valid ${label}`);
  return match;
}

function existingAccount(data: CrmData, id: string | undefined): string {
  if (!data.accounts.some((account) => account.id === id)) throw new CrmError("Select a valid account");
  return id as string;
}

function fields(data: CrmData, tab: Tab, values: Values) {
  switch (tab) {
    case "accounts":
      return { name: text(values.name, "Company name", 120), region: text(values.region, "Region", 80) };
    case "contacts":
      return {
        account: existingAccount(data, values.account),
        name: text(values.name, "Contact name", 120),
        email: text(values.email, "Email", 160),
      };
    case "activities":
      return {
        account: existingAccount(data, values.account),
        type: oneOf(values.type, ACTIVITY_TYPES, "activity type"),
        note: text(values.note, "Notes", 1200),
      };
    case "tasks":
      if (!isValidDate(values.due ?? "")) throw new CrmError("Enter a valid due date");
      return {
        account: existingAccount(data, values.account),
        title: text(values.title, "Task title", 180),
        due: values.due,
        status: oneOf(values.status, STATUSES, "status"),
        priority: oneOf(values.priority, PRIORITIES, "priority"),
      };
  }
}

/** Adds a record, or updates the one with the given id. */
export function saveRecord(data: CrmData, tab: Tab, values: Values, id?: string, now = new Date()): CrmData {
  const changes = fields(data, tab, values);
  const records: { id: string }[] = data[tab];
  if (id) {
    if (!records.some((record) => record.id === id)) throw new CrmError("Record not found");
    return {
      ...data,
      [tab]: records.map((record) => (record.id === id ? { ...record, ...changes } : record)),
    };
  }
  const created = { id: newId(), ...changes, ...(tab === "activities" && { date: now.toISOString() }) };
  return { ...data, [tab]: [created, ...records] };
}

export function patchTask(data: CrmData, id: string, patch: { status?: Status; priority?: Priority }): CrmData {
  return { ...data, tasks: data.tasks.map((task) => (task.id === id ? { ...task, ...patch } : task)) };
}

export function deleteRecord(data: CrmData, collection: keyof CrmData, id: string): CrmData {
  if (collection === "accounts") {
    const linked = [data.contacts, data.activities, data.tasks, data.conversations].some((records) =>
      records.some((record) => record.account === id),
    );
    if (linked) throw new CrmError("Delete this account's contacts, activities, tasks and conversations first");
  }
  const records: { id: string }[] = data[collection];
  return { ...data, [collection]: records.filter((record) => record.id !== id) };
}

const DAYS_TO_REPLY: Record<Priority, number> = { High: 0, Medium: 1, Low: 3 };

/** Logs an analysed message as a conversation, with its follow-up task and an activity. */
export function addConversation(
  data: CrmData,
  input: { account: string; message: string },
  analyse: (message: string) => Analysis,
  now = new Date(),
): CrmData {
  const account = existingAccount(data, input.account);
  const message = text(input.message, "Message", 2500);
  const analysis = analyse(message);
  const { topic, priority, escalation } = analysis;
  const id = newId();
  const task: Task = {
    id: newId(),
    account,
    title: `${escalation ? "Review" : "Follow up"}: ${topic}`,
    due: addDays(localToday(now), DAYS_TO_REPLY[priority]),
    status: "Open",
    priority,
    conversation: id,
  };
  const activity: Activity = {
    id: newId(),
    account,
    type: "Agent",
    note: `Classified ${topic} · ${priority} priority · ${escalation ? "Human review required" : "Draft prepared"}`,
    date: now.toISOString(),
  };
  return {
    ...data,
    conversations: [
      {
        id,
        account,
        message,
        ...analysis,
        created: now.toISOString(),
        status: escalation ? "Needs review" : "Draft ready",
        task: task.id,
      },
      ...data.conversations,
    ],
    tasks: [task, ...data.tasks],
    activities: [activity, ...data.activities],
  };
}

export function reviewConversation(data: CrmData, id: string, draft: string): CrmData {
  const reviewed = text(draft, "Draft", 1800);
  return {
    ...data,
    conversations: data.conversations.map((conversation) =>
      conversation.id === id ? { ...conversation, draft: reviewed, status: "Reviewed" } : conversation,
    ),
  };
}

export const dueTasks = (data: CrmData, today = localToday()) =>
  data.tasks.filter((task) => task.status !== "Completed" && task.due <= today);

/** Logs one reminder a day for each unfinished task that is due or overdue. */
export function logReminders(data: CrmData, now = new Date()): CrmData {
  const today = localToday(now);
  const tasks = dueTasks(data, today).filter((task) => task.reminded !== today);
  const ids = new Set(tasks.map((task) => task.id));
  const reminders = tasks.map(
    (task): Activity => ({
      id: newId(),
      account: task.account,
      type: "Follow-up",
      note: `Reminder: ${task.title} is ${task.due < today ? "overdue" : "due today"}`,
      date: now.toISOString(),
    }),
  );
  return {
    ...data,
    tasks: data.tasks.map((task) => (ids.has(task.id) ? { ...task, reminded: today } : task)),
    activities: [...reminders, ...data.activities],
  };
}

export const STATUSES = ["Open", "In Progress", "Pending", "Completed"] as const;
export const PRIORITIES = ["Low", "Medium", "High"] as const;
/** Types a person can log. The workflows below add "Agent" and "Follow-up". */
export const MANUAL_ACTIVITY_TYPES = ["Call", "Email", "Meeting"] as const;
export const ACTIVITY_TYPES = [...MANUAL_ACTIVITY_TYPES, "Agent", "Follow-up"] as const;
export const CONVERSATION_STATUSES = ["Needs review", "Draft ready", "Reviewed"] as const;
export const STAGES = ["Lead", "Qualified", "Proposal", "Negotiation", "Won", "Lost"] as const;
export const TABS = ["accounts", "contacts", "deals", "activities", "tasks"] as const;

export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export type Stage = (typeof STAGES)[number];
export type Tab = (typeof TABS)[number];

export type Account = { id: string; name: string; region: string };
export type Contact = { id: string; account: string; name: string; email: string };
export type Deal = {
  id: string;
  account: string;
  title: string;
  /** Whole euros. */
  value: number;
  stage: Stage;
  /** Calendar date it closed or is expected to, YYYY-MM-DD. */
  close: string;
};
export type Activity = {
  id: string;
  account: string;
  type: ActivityType;
  note: string;
  /** ISO timestamp. */
  date: string;
};
export type Task = {
  id: string;
  account: string;
  title: string;
  /** Calendar date, YYYY-MM-DD. */
  due: string;
  status: Status;
  priority: Priority;
  /** The conversation that created this task, if any. */
  conversation?: string | null;
  /** Calendar date a follow-up reminder was last logged. */
  reminded?: string | null;
};

/** What an engine concludes from a customer message. */
export type Analysis = {
  topic: string;
  priority: Priority;
  escalation: boolean;
  draft: string;
  reason: string;
  engine: string;
};

/** A task the assistant proposes. It is saved only when the user adds it. */
export type Suggestion = Pick<Task, "title" | "due" | "priority"> & { reason: string };
export type AccountSummary = { summary: string; nextSteps: Suggestion[] };
export type EmailDraft = { subject: string; body: string };
/** An assistant answer, with what produced it: a Claude model or the rules. */
export type Answer<T> = T & { engine: string };

export type Conversation = Analysis & {
  id: string;
  account: string;
  message: string;
  created: string;
  status: (typeof CONVERSATION_STATUSES)[number];
};

export type CrmData = {
  accounts: Account[];
  contacts: Contact[];
  deals: Deal[];
  activities: Activity[];
  tasks: Task[];
  conversations: Conversation[];
};

export type StatusFilter = "" | Status | "Overdue";
export type PriorityFilter = "" | Priority;

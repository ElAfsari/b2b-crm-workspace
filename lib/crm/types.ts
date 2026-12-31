export const STATUSES = ["Open", "In Progress", "Pending", "Completed"] as const;
export const PRIORITIES = ["Low", "Medium", "High"] as const;
export const ACTIVITY_TYPES = ["Call", "Email", "Meeting"] as const;
export const TABS = ["accounts", "contacts", "activities", "tasks"] as const;

export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export type Tab = (typeof TABS)[number];

export type Account = { id: string; name: string; region: string };
export type Contact = { id: string; account: string; name: string; email: string };
export type Activity = { id: string; account: string; type: ActivityType; note: string };
export type Task = {
  id: string;
  account: string;
  title: string;
  /** Calendar date, YYYY-MM-DD. */
  due: string;
  status: Status;
  priority: Priority;
};

export type CrmData = {
  accounts: Account[];
  contacts: Contact[];
  activities: Activity[];
  tasks: Task[];
};

export type StatusFilter = "" | Status | "Overdue";
export type PriorityFilter = "" | Priority;

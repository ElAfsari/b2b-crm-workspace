import {
  TABS,
  type CrmData,
  type PriorityFilter,
  type StatusFilter,
  type Tab,
  type Task,
} from "./types";

/** Today's date in the user's own time zone, as YYYY-MM-DD. */
export function localToday(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function isOverdue(task: Task, today = localToday()): boolean {
  return task.status !== "Completed" && task.due < today;
}

/** True only for real calendar dates written as YYYY-MM-DD. */
export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function accountName(data: CrmData, id: string): string {
  return data.accounts.find((a) => a.id === id)?.name ?? "";
}

export function initials(name: string): string {
  return name.split(" ").map((word) => word[0] ?? "").slice(0, 2).join("");
}

/** Matches the visible text of a record, including its account's name. */
export function searchRecords<T extends Tab>(data: CrmData, tab: T, query: string): CrmData[T] {
  const q = query.toLowerCase().trim();
  const matches = (record: CrmData[Tab][number]) =>
    Object.entries(record)
      .filter(([key]) => key !== "id")
      .map(([key, value]) => (key === "account" ? accountName(data, value) : value))
      .join(" ")
      .toLowerCase()
      .includes(q);
  return (data[tab] as CrmData[Tab][number][]).filter(matches) as CrmData[T];
}

export function filterTasks(
  tasks: Task[],
  status: StatusFilter,
  priority: PriorityFilter,
  today = localToday(),
): Task[] {
  return tasks.filter(
    (task) =>
      (!status || (status === "Overdue" ? isOverdue(task, today) : task.status === status)) &&
      (!priority || task.priority === priority),
  );
}

type StoredTask = Omit<Task, "status" | "priority"> & Partial<Task> & { done?: boolean };

/** Reads saved data, upgrading V2 tasks that only had a `done` flag. Returns null if unusable. */
export function parseStored(raw: string | null): CrmData | null {
  if (!raw) return null;
  try {
    const stored = JSON.parse(raw);
    if (!TABS.every((tab) => Array.isArray(stored?.[tab]))) return null;
    return {
      accounts: stored.accounts,
      contacts: stored.contacts,
      activities: stored.activities,
      tasks: stored.tasks.map(({ done, ...task }: StoredTask) => ({
        ...task,
        status: task.status || (done ? "Completed" : "Open"),
        priority: task.priority || "Medium",
      })),
    };
  } catch {
    return null;
  }
}

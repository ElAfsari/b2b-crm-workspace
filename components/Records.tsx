"use client";

import type { ReactNode } from "react";
import { Choices } from "./Choices";
import { accountName, filterTasks, initials, isOverdue, isValidDate, searchRecords } from "@/lib/crm/logic";
import { updateCrm } from "@/lib/crm/store";
import {
  PRIORITIES,
  STATUSES,
  type Account,
  type CrmData,
  type Priority,
  type PriorityFilter,
  type Status,
  type StatusFilter,
  type Tab,
  type Task,
} from "@/lib/crm/types";

export type TaskFilters = { status: StatusFilter; priority: PriorityFilter };

type Props = {
  data: CrmData;
  tab: Tab;
  query: string;
  filters: TaskFilters;
  onFilters: (filters: TaskFilters) => void;
};

const COLUMNS: Record<Tab, string[]> = {
  accounts: ["name", "region"],
  contacts: ["account", "name", "email"],
  activities: ["account", "type", "note"],
  tasks: ["account", "title", "due", "status", "priority"],
};

function patchTask(id: string, patch: Partial<Task>) {
  updateCrm((data) => ({
    ...data,
    tasks: data.tasks.map((task) => (task.id === id ? { ...task, ...patch } : task)),
  }));
}

function editTask(task: Task) {
  const title = prompt("Task title", task.title)?.trim();
  if (!title) return;
  const due = prompt("Due date (YYYY-MM-DD)", task.due)?.trim();
  if (!due) return;
  if (!isValidDate(due)) {
    alert("Enter a valid date as YYYY-MM-DD");
    return;
  }
  patchTask(task.id, { title, due });
}

function deleteTask(id: string) {
  if (!confirm("Delete this task?")) return;
  updateCrm((data) => ({ ...data, tasks: data.tasks.filter((task) => task.id !== id) }));
}

function editAccount(account: Account) {
  const name = prompt("Company name", account.name)?.trim();
  if (!name) return;
  updateCrm((data) => ({
    ...data,
    accounts: data.accounts.map((a) => (a.id === account.id ? { ...a, name } : a)),
  }));
}

export function Records({ data, tab, query, filters, onFilters }: Props) {
  const rows = recordRows({ data, tab, query, filters });

  return (
    <>
      <h2>
        {tab[0].toUpperCase() + tab.slice(1)} <small>({rows.length})</small>
      </h2>
      {tab === "tasks" && (
        <div className="filters">
          <label>
            Status{" "}
            <Choices
              label="Status filter"
              values={["", ...STATUSES, "Overdue"]}
              value={filters.status}
              onChange={(e) => onFilters({ ...filters, status: e.target.value as StatusFilter })}
            />
          </label>
          <label>
            Priority{" "}
            <Choices
              label="Priority filter"
              className="toned"
              values={["", ...PRIORITIES]}
              value={filters.priority}
              onChange={(e) => onFilters({ ...filters, priority: e.target.value as PriorityFilter })}
            />
          </label>
        </div>
      )}
      <table>
        <thead>
          <tr>
            {COLUMNS[tab].map((column) => (
              <th key={column}>{column}</th>
            ))}
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, cells }) => (
            <tr key={id}>
              {cells.map((cell, index) => (
                <td key={index}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p>No matching records.</p>}
    </>
  );
}

type Row = { id: string; cells: ReactNode[] };

/** Cells follow the order of COLUMNS, with the row's actions last. */
function recordRows({ data, tab, query, filters }: Omit<Props, "onFilters">): Row[] {
  switch (tab) {
    case "accounts":
      return searchRecords(data, tab, query).map((account) => ({
        id: account.id,
        cells: [
          <>
            <span className="avatar">{initials(account.name)}</span>
            <strong>{account.name}</strong>
          </>,
          account.region,
          <button className="secondary" onClick={() => editAccount(account)}>Edit</button>,
        ],
      }));
    case "contacts":
      return searchRecords(data, tab, query).map((contact) => ({
        id: contact.id,
        cells: [accountName(data, contact.account), contact.name, contact.email, "—"],
      }));
    case "activities":
      return searchRecords(data, tab, query).map((activity) => ({
        id: activity.id,
        cells: [accountName(data, activity.account), activity.type, activity.note, "—"],
      }));
    case "tasks":
      return filterTasks(searchRecords(data, tab, query), filters.status, filters.priority).map((task) => ({
        id: task.id,
        cells: [
          accountName(data, task.account),
          task.title,
          task.due,
          <>
            <Choices
              label="Status"
              className="toned"
              values={STATUSES}
              value={task.status}
              onChange={(e) => patchTask(task.id, { status: e.target.value as Status })}
            />{" "}
            {isOverdue(task) && <span className="tag">Overdue</span>}
          </>,
          <Choices
            label="Priority"
            className="toned"
            values={PRIORITIES}
            value={task.priority}
            onChange={(e) => patchTask(task.id, { priority: e.target.value as Priority })}
          />,
          <>
            <button className="secondary" onClick={() => editTask(task)}>Edit</button>{" "}
            <button className="secondary" onClick={() => deleteTask(task.id)}>Delete</button>
          </>,
        ],
      }));
  }
}

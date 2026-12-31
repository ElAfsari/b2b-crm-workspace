"use client";

import { useState, type ReactNode } from "react";
import { NOUNS, RecordDialog } from "./RecordDialog";
import { Empty, Hero, Options, Panel, Pill, Stats, ToneSelect } from "./ui";
import { deleteRecord, patchTask } from "@/lib/crm/actions";
import { accountName, filterTasks, formatDate, initials, isOverdue, searchRecords } from "@/lib/crm/logic";
import { updateCrm, useCrm } from "@/lib/crm/store";
import {
  PRIORITIES,
  STATUSES,
  type CrmData,
  type Priority,
  type PriorityFilter,
  type Status,
  type StatusFilter,
  type Tab,
} from "@/lib/crm/types";

const PAGES: Record<Tab, { title: string; text: string; columns: string[] }> = {
  accounts: { title: "Accounts", text: "Manage your partner companies.", columns: ["Company", "Region"] },
  contacts: {
    title: "Contacts",
    text: "Keep business relationships organized.",
    columns: ["Contact", "Account", "Email"],
  },
  activities: {
    title: "Activities",
    text: "Track conversations and customer interactions.",
    columns: ["Account", "Type", "Notes", "Date"],
  },
  tasks: {
    title: "Tasks",
    text: "Manage every follow-up and keep priorities visible.",
    columns: ["Task", "Account", "Due date", "Status", "Priority"],
  },
};

export function RecordsPage({ tab }: { tab: Tab }) {
  const data = useCrm();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("");
  const [priority, setPriority] = useState<PriorityFilter>("");
  const [dialog, setDialog] = useState<{ record?: CrmData[Tab][number] } | null>(null);
  const { title, text, columns } = PAGES[tab];
  const rows = recordRows(data, tab, query, status, priority);

  function remove(id: string) {
    if (!confirm(`Delete this ${NOUNS[tab]}?`)) return;
    updateCrm((current) => deleteRecord(current, tab, id), "Record deleted");
  }

  return (
    <>
      <Hero
        title={title}
        text={text}
        action={<button className="btn" onClick={() => setDialog({})}>New {NOUNS[tab]}</button>}
      />
      <Stats data={data} />
      <Panel title={title}>
        <div className="toolbar">
          <input
            className="search"
            placeholder={`Search ${tab}…`}
            aria-label={`Search ${tab}`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {tab === "tasks" && (
            <>
              <select
                aria-label="Status filter"
                value={status}
                onChange={(e) => setStatus(e.target.value as StatusFilter)}
              >
                <option value="">All statuses</option>
                <Options values={[...STATUSES, "Overdue"]} />
              </select>
              <select
                aria-label="Priority filter"
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityFilter)}
              >
                <option value="">All priorities</option>
                <Options values={PRIORITIES} />
              </select>
            </>
          )}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column}>{column}</th>
                ))}
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ record, cells }) => (
                <tr key={record.id}>
                  {cells.map((cell, index) => (
                    <td key={columns[index]}>{cell}</td>
                  ))}
                  <td>
                    <div className="actions">
                      <button className="btn outline sm" onClick={() => setDialog({ record })}>
                        Edit
                      </button>
                      <button className="btn danger sm" onClick={() => remove(record.id)}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <Empty>No matching records.</Empty>}
        </div>
      </Panel>
      {dialog && <RecordDialog data={data} tab={tab} record={dialog.record} onClose={() => setDialog(null)} />}
    </>
  );
}

type Row = { record: CrmData[Tab][number]; cells: ReactNode[] };

/** Cells follow the order of the page's columns. */
function recordRows(
  data: CrmData,
  tab: Tab,
  query: string,
  status: StatusFilter,
  priority: PriorityFilter,
): Row[] {
  switch (tab) {
    case "accounts":
      return searchRecords(data, tab, query).map((account) => ({
        record: account,
        cells: [<Name key="name" value={account.name} />, account.region],
      }));
    case "contacts":
      return searchRecords(data, tab, query).map((contact) => ({
        record: contact,
        cells: [<Name key="name" value={contact.name} />, accountName(data, contact.account), contact.email],
      }));
    case "activities":
      return searchRecords(data, tab, query).map((activity) => ({
        record: activity,
        cells: [
          accountName(data, activity.account),
          <Pill key="type" value={activity.type} />,
          activity.note,
          formatDate(activity.date),
        ],
      }));
    case "tasks":
      return filterTasks(searchRecords(data, tab, query), status, priority).map((task) => ({
        record: task,
        cells: [
          <div key="title">
            <b>{task.title}</b>
            {task.conversation && <div className="agent-tag">Agent workflow</div>}
          </div>,
          accountName(data, task.account),
          <div key="due">
            {formatDate(task.due)}
            {isOverdue(task) && <div className="overdue">Overdue</div>}
          </div>,
          <ToneSelect
            key="status"
            aria-label="Status"
            values={STATUSES}
            value={task.status}
            onChange={(e) => {
              const next = e.target.value as Status;
              updateCrm((current) => patchTask(current, task.id, { status: next }), "Task updated");
            }}
          />,
          <ToneSelect
            key="priority"
            aria-label="Priority"
            values={PRIORITIES}
            value={task.priority}
            onChange={(e) => {
              const next = e.target.value as Priority;
              updateCrm((current) => patchTask(current, task.id, { priority: next }), "Task updated");
            }}
          />,
        ],
      }));
  }
}

function Name({ value }: { value: string }) {
  return (
    <div className="rowname">
      <span className="avatar">{initials(value)}</span>
      <b>{value}</b>
    </div>
  );
}

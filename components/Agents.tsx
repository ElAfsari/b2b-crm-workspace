"use client";

import type { FormEvent } from "react";
import type { Report } from "@/app/(workspace)/operations/page";
import { Empty, Field, Panel, Pill } from "./ui";
import { formatDate } from "@/lib/crm/logic";
import { levelNames, levels, type Level } from "@/lib/crm/operations";

type ApprovalsProps = {
  proposals: Report["proposals"];
  busy: boolean;
  onDecide: (id: string, approve: boolean) => void;
};

/** What agents want to do, or did, and the person's decision. */
export function Approvals({ proposals, busy, onDecide }: ApprovalsProps) {
  const waiting = proposals.filter(({ status }) => status === "Pending").length;
  return (
    <Panel title="Agent approvals" sub={`${waiting} waiting · Approving adds the task to the CRM`}>
      {proposals.map(({ id, account, agent, title, due, priority, reason, status }) => (
        <div className="ops-row" key={id}>
          <div>
            <b dir="auto">{title}</b>
            <div dir="auto">{reason}</div>
          </div>
          <div>
            {account} · {priority} · due {formatDate(due)}
            <div>Proposed by {agent}</div>
          </div>
          {status === "Pending" ? (
            <div className="actions">
              <button className="btn sm" disabled={busy} aria-label={`Approve: ${title}`} onClick={() => onDecide(id, true)}>
                Approve
              </button>
              <button
                className="btn outline sm"
                disabled={busy}
                aria-label={`Reject: ${title}`}
                onClick={() => onDecide(id, false)}
              >
                Reject
              </button>
            </div>
          ) : (
            <div>
              <Pill value={status} />
            </div>
          )}
        </div>
      ))}
      {!proposals.length && <Empty>No agent has proposed anything yet.</Empty>}
    </Panel>
  );
}

type AccessProps = {
  keys: Report["keys"];
  created?: string;
  busy: boolean;
  onCreate: (name: string, level: Level) => void;
  onRevoke: (id: string) => void;
};

/** The keys that let agents in, each with its access level. */
export function AgentAccess({ keys, created, busy, onCreate, onRevoke }: AccessProps) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    onCreate(String(fields.get("name")), fields.get("level") as Level);
  }

  return (
    <Panel title="Agent access" sub="Each agent gets its own key with the least access it needs. Revoking a key stops the agent at once.">
      {keys.map(({ id, name, level, lastUsedAt }) => (
        <div className="ops-row" key={id}>
          <div>
            <b dir="auto">{name}</b>
            <div>{lastUsedAt ? `Last used ${new Date(lastUsedAt).toLocaleString()}` : "Never used"}</div>
          </div>
          <div>
            {level}
            <div>{levels[level]}</div>
          </div>
          <div>
            <button
              className="btn outline sm"
              disabled={busy}
              aria-label={`Revoke ${name}`}
              onClick={() => confirm(`Revoke the key of "${name}"? The agent loses access.`) && onRevoke(id)}
            >
              Revoke
            </button>
          </div>
        </div>
      ))}
      <div className="panel-body">
        {created && (
          <div className="key" role="status">
            <b>Copy this key now. It is not shown again.</b>
            <code>{created}</code>
          </div>
        )}
        <form key={keys.length} className="ops-grid" onSubmit={submit}>
          <Field label="Agent name">
            <input name="name" required maxLength={60} placeholder="Deal follow-up agent" />
          </Field>
          <Field label="Access level">
            <select name="level" defaultValue="Human in the loop">
              {levelNames.map((level) => (
                <option key={level}>{level}</option>
              ))}
            </select>
          </Field>
          <div>
            <button className="btn" disabled={busy}>
              Create key
            </button>
          </div>
        </form>
      </div>
    </Panel>
  );
}

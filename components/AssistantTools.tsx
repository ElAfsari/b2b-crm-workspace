"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { AccountSelect, Empty, Field, Panel, Pill } from "./ui";
import { accountName, formatDate, localToday } from "@/lib/crm/logic";
import { askAssistant, saveCrm, useCrm } from "@/lib/crm/store";
import type { AccountSummary, Answer, EmailDraft, Suggestion } from "@/lib/crm/types";
import { notify } from "@/lib/toast";

export type AccountChoice = { account: string; onAccount: (id: string) => void };

type Reply<T> = { id: number; account: string; answer: Answer<T> };

/** The latest answer of one assistant tool, with the account it is about. */
function useAssistant<T>(tool: Parameters<typeof askAssistant>[0]) {
  const [reply, setReply] = useState<Reply<T> | null>(null);
  const [asking, setAsking] = useState(false);

  async function ask(account: string, body: object = {}) {
    setAsking(true);
    const answer = await askAssistant<T>(tool, { account, today: localToday(), ...body });
    if (answer) setReply({ id: Date.now(), account, answer });
    setAsking(false);
  }
  return { reply, asking, ask };
}

export function SummaryTool({ account, onAccount }: AccountChoice) {
  const data = useCrm();
  const { reply, asking, ask } = useAssistant<AccountSummary>("summary");

  return (
    <div className="cols">
      <Panel title="Summarize an account" sub="Where the relationship stands and what to do next.">
        <ToolForm account={account} onAccount={onAccount} asking={asking} submit="Summarize" onSubmit={() => ask(account)}>
          <div className="note">Reads the account&apos;s activities, tasks and conversations. Nothing is saved.</div>
        </ToolForm>
      </Panel>
      <Panel title={reply ? accountName(data, reply.account) : "Summary"} sub="Check it before you act on it.">
        {reply ? (
          <div className="panel-body stack">
            <div className="result">
              <p dir="auto">{reply.answer.summary}</p>
              <Engine name={reply.answer.engine} />
            </div>
            <h3>Suggested next steps</h3>
            <Suggestions key={reply.id} account={reply.account} items={reply.answer.nextSteps} empty="No new steps to suggest." />
          </div>
        ) : (
          <Empty>Choose an account to see its summary and suggested next steps.</Empty>
        )}
      </Panel>
    </div>
  );
}

export function EmailTool({ account, onAccount }: AccountChoice) {
  const data = useCrm();
  const { reply, asking, ask } = useAssistant<EmailDraft>("email");
  const contacts = data.contacts.filter((contact) => contact.account === account);

  function submit(form: FormData) {
    void ask(account, { purpose: form.get("purpose"), contact: form.get("contact") || undefined });
  }

  async function copy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await navigator.clipboard.writeText(`${form.get("subject")}\n\n${form.get("body")}`);
      notify("Email copied");
    } catch {
      notify("Could not copy. Select the text instead.", true);
    }
  }

  return (
    <div className="cols">
      <Panel title="Draft an email" sub="Written from the account's history and your purpose.">
        <ToolForm account={account} onAccount={onAccount} asking={asking} submit="Write draft" onSubmit={submit}>
          <Field label="Recipient">
            {/* Starts over when the account changes, since its contacts do too. */}
            <select key={account} name="contact" defaultValue={contacts[0]?.id ?? ""}>
              <option value="">No specific person</option>
              {contacts.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contact.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Purpose">
            <textarea
              name="purpose"
              dir="auto"
              required
              maxLength={1200}
              placeholder="For example: propose a call next week about the spring order"
            />
          </Field>
        </ToolForm>
      </Panel>
      <Panel title="Email draft" sub={reply ? accountName(data, reply.account) : "Edit it before you use it."}>
        {reply ? (
          <form key={reply.id} className="panel-body form-grid" onSubmit={copy}>
            <Field label="Subject">
              <input name="subject" dir="auto" defaultValue={reply.answer.subject} />
            </Field>
            <Field label="Email">
              <textarea name="body" dir="auto" rows={12} defaultValue={reply.answer.body} />
            </Field>
            <button type="submit" className="btn">
              Copy email
            </button>
            <Engine name={reply.answer.engine} />
            <span className="agent-tag">Draft only. Nothing is sent to customers.</span>
          </form>
        ) : (
          <Empty>Say what the email is for to get a subject and a draft.</Empty>
        )}
      </Panel>
    </div>
  );
}

export function NotesTool({ account, onAccount }: AccountChoice) {
  const data = useCrm();
  const { reply, asking, ask } = useAssistant<{ tasks: Suggestion[] }>("tasks");

  return (
    <div className="cols">
      <Panel title="Find tasks in meeting notes" sub="Paste notes to get tasks with due dates and priorities.">
        <ToolForm
          account={account}
          onAccount={onAccount}
          asking={asking}
          submit="Find tasks"
          onSubmit={(form) => ask(account, { note: form.get("note") })}
        >
          <Field label="Meeting notes">
            <textarea
              name="note"
              dir="auto"
              required
              rows={8}
              maxLength={5000}
              placeholder="For example: Send the new price list by Friday. They will confirm quantities next week."
            />
          </Field>
        </ToolForm>
      </Panel>
      <Panel title="Tasks found" sub={reply ? accountName(data, reply.account) : "You choose which ones to add."}>
        {reply ? (
          <div className="panel-body stack">
            <Suggestions key={reply.id} account={reply.account} items={reply.answer.tasks} empty="No tasks found in these notes." />
            <Engine name={reply.answer.engine} />
          </div>
        ) : (
          <Empty>Tasks from your notes appear here for review.</Empty>
        )}
      </Panel>
    </div>
  );
}

type ToolFormProps = AccountChoice & {
  asking: boolean;
  submit: string;
  onSubmit: (form: FormData) => unknown;
  children: ReactNode;
};

function ToolForm({ account, onAccount, asking, submit, onSubmit, children }: ToolFormProps) {
  const data = useCrm();
  return (
    <form
      className="panel-body form-grid"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(new FormData(event.currentTarget));
      }}
    >
      <Field label="Customer account">
        <AccountSelect accounts={data.accounts} value={account} onChange={(e) => onAccount(e.target.value)} />
      </Field>
      {children}
      <button type="submit" className="btn" disabled={asking}>
        {asking ? "Working…" : submit}
      </button>
    </form>
  );
}

const Engine = ({ name }: { name: string }) => <span className="sub">Engine: {name}</span>;

/** Proposed tasks, each saved only when the user adds it. */
function Suggestions({ account, items, empty }: { account: string; items: Suggestion[]; empty: string }) {
  const [added, setAdded] = useState<number[]>([]);
  const [adding, setAdding] = useState<number | null>(null);

  async function add(index: number) {
    const { title, due, priority } = items[index];
    setAdding(index);
    const saved = await saveCrm("POST", "tasks", { account, title, due, priority, status: "Open" }, "Task added");
    if (saved) setAdded((current) => [...current, index]);
    setAdding(null);
  }

  if (!items.length) return <p className="sub">{empty}</p>;
  return (
    <div>
      {items.map((item, index) => (
        <div className="timeline-item suggestion" key={index}>
          <div>
            <b dir="auto">{item.title}</b>
            <p dir="auto">{item.reason}</p>
            <div className="result-row">
              <Pill value={item.priority} />
              <span className="sub">Due {formatDate(item.due)}</span>
            </div>
          </div>
          <button
            className="btn outline sm"
            aria-label={`Add task: ${item.title}`}
            disabled={adding !== null || added.includes(index)}
            onClick={() => add(index)}
          >
            {added.includes(index) ? "Added" : "Add task"}
          </button>
        </div>
      ))}
    </div>
  );
}

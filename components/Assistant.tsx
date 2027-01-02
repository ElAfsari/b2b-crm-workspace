"use client";

import { useState, type FormEvent } from "react";
import { EmailTool, NotesTool, SummaryTool, type AccountChoice } from "./AssistantTools";
import { ConversationReview } from "./ConversationReview";
import { AccountSelect, Empty, Field, Hero, Panel } from "./ui";
import { localToday } from "@/lib/crm/logic";
import { saveCrm, useCrm, useCrmState } from "@/lib/crm/store";

const TOOLS = [
  { id: "triage", name: "Customer message", Tool: MessageTool },
  { id: "summary", name: "Account summary", Tool: SummaryTool },
  { id: "email", name: "Email draft", Tool: EmailTool },
  { id: "tasks", name: "Meeting notes", Tool: NotesTool },
];

const SAMPLES = [
  ["Urgent delivery", "Our delivery has been delayed and we need an urgent update."],
  ["Product enquiry", "Could you share your latest product catalogue?"],
  ["Billing issue", "There is an error with our invoice. Please help."],
];

export function Assistant({ skill }: { skill?: string }) {
  const [shown, setShown] = useState(TOOLS.find(tool => tool.id === skill)?.name ?? TOOLS[0].name);
  const [account, setAccount] = useState("");

  return (
    <>
      <Hero
        title="AI Assistant"
        text="Summaries, next steps, email drafts and tasks. Claude suggests, you decide. Without Claude, simple rules answer."
      />
      <div className="tools" role="group" aria-label="Assistant tools">
        {TOOLS.map(({ name }) => (
          <button
            key={name}
            className={name === shown ? "btn sm" : "btn outline sm"}
            aria-pressed={name === shown}
            onClick={() => setShown(name)}
          >
            {name}
          </button>
        ))}
      </div>
      {/* All stay mounted, so switching does not lose an answer. */}
      {TOOLS.map(({ name, Tool }) => (
        <div key={name} hidden={name !== shown}>
          <Tool account={account} onAccount={setAccount} />
        </div>
      ))}
    </>
  );
}

function MessageTool({ account, onAccount }: AccountChoice) {
  const data = useCrm();
  const { saving } = useCrmState();
  const [message, setMessage] = useState("");
  const latest = data.conversations[0];

  async function submit(event: FormEvent) {
    event.preventDefault();
    const saved = await saveCrm(
      "POST",
      "conversations",
      { account, message, today: localToday() },
      "Conversation analyzed, task created and activity logged",
    );
    if (saved) setMessage("");
  }

  return (
    <div className="cols">
      <Panel title="Analyze a customer request" sub="Sorts the message, drafts a reply and creates a follow-up task.">
        <div className="panel-body">
          <form className="form-grid" onSubmit={submit}>
            <Field label="Customer account">
              <AccountSelect accounts={data.accounts} value={account} onChange={(e) => onAccount(e.target.value)} />
            </Field>
            <Field label="Incoming message">
              <textarea
                dir="auto"
                required
                maxLength={2500}
                placeholder="Enter a synthetic customer message…"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </Field>
            <div>
              <div className="sub">Try an example</div>
              <div className="sample">
                {SAMPLES.map(([label, text]) => (
                  <button
                    type="button"
                    key={label}
                    onClick={() => {
                      setMessage(text);
                      onAccount(account || (data.accounts[0]?.id ?? ""));
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <button type="submit" className="btn" disabled={saving}>
              {saving ? "Working…" : "Analyze & create task"}
            </button>
            <div className="note">
              Logs the conversation, assigns a priority, creates a task with a due date and records an
              activity. Escalated requests are marked for human review.
            </div>
          </form>
        </div>
      </Panel>
      <Panel title="Latest analysis" sub="Review the routing decision before responding.">
        {latest ? (
          <ConversationReview data={data} conversation={latest} />
        ) : (
          <Empty>Analyze a message to see its topic, priority, draft response and generated task.</Empty>
        )}
      </Panel>
    </div>
  );
}

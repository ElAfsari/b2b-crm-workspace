"use client";

import Link from "next/link";
import { ConversationReview } from "./ConversationReview";
import { Empty, Hero, Panel, Pill } from "./ui";
import { deleteRecord } from "@/lib/crm/actions";
import { accountName, formatDate } from "@/lib/crm/logic";
import { updateCrm, useCrm } from "@/lib/crm/store";

export function Conversations() {
  const data = useCrm();

  function remove(id: string) {
    if (!confirm("Delete this conversation? Its task and activity are kept.")) return;
    updateCrm((current) => deleteRecord(current, "conversations", id), "Conversation deleted");
  }

  return (
    <>
      <Hero
        title="Conversation history"
        text="Review agent decisions, track escalation and refine response drafts."
      />
      <Panel
        title="Incoming requests"
        action={<Link className="btn secondary" href="/assistant">New request</Link>}
      >
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Account / Message</th>
                <th>Topic</th>
                <th>Priority</th>
                <th>Review status</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.conversations.map((conversation) => (
                <tr key={conversation.id}>
                  <td>
                    <b>{accountName(data, conversation.account)}</b>
                    <br />
                    {conversation.message.length > 100
                      ? `${conversation.message.slice(0, 100)}…`
                      : conversation.message}
                  </td>
                  <td>{conversation.topic}</td>
                  <td>
                    <Pill value={conversation.priority} />
                  </td>
                  <td>
                    <Pill value={conversation.status} />
                  </td>
                  <td>{formatDate(conversation.created)}</td>
                  <td>
                    <div className="actions">
                      <Link className="btn secondary sm" href={`/conversations/${conversation.id}`}>
                        Review
                      </Link>
                      <button className="btn danger sm" onClick={() => remove(conversation.id)}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.conversations.length === 0 && (
            <Empty>No conversations yet. Analyze a message to get started.</Empty>
          )}
        </div>
      </Panel>
    </>
  );
}

export function ConversationDetail({ id }: { id: string }) {
  const data = useCrm();
  const conversation = data.conversations.find((c) => c.id === id);
  return (
    <Panel
      title={conversation ? accountName(data, conversation.account) : "Conversation not found"}
      sub={conversation && formatDate(conversation.created)}
      action={<Link className="btn outline sm" href="/conversations">All conversations</Link>}
    >
      {conversation ? (
        <ConversationReview data={data} conversation={conversation} />
      ) : (
        <Empty>It may have been deleted or the demo data was reset.</Empty>
      )}
    </Panel>
  );
}

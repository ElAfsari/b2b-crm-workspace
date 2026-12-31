"use client";

import Link from "next/link";
import type { FormEvent } from "react";
import { Field, Pill } from "./ui";
import { reviewConversation } from "@/lib/crm/actions";
import { updateCrm } from "@/lib/crm/store";
import type { Conversation, CrmData } from "@/lib/crm/types";

export function ConversationReview({ data, conversation }: { data: CrmData; conversation: Conversation }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const draft = String(new FormData(event.currentTarget).get("draft"));
    updateCrm(
      (current) => reviewConversation(current, conversation.id, draft),
      "Conversation saved (no message sent)",
    );
  }

  return (
    <div className="panel-body stack">
      <div className="result">
        <div className="result-row">
          <Pill value={conversation.topic} />
          <Pill value={conversation.priority} />
          <Pill value={conversation.status} />
        </div>
        <p>
          <b>Message:</b> {conversation.message}
        </p>
        <p>
          <b>Decision:</b> {conversation.reason}
        </p>
        <p>
          <b>Routing:</b> {conversation.escalation ? "Human review required" : "Standard follow-up"}
        </p>
        <p>
          <b>Engine:</b> {conversation.engine}
        </p>
        <p>
          <b>Task:</b> {data.tasks.find((task) => task.id === conversation.task)?.title ?? "Deleted"}
        </p>
      </div>
      <form key={conversation.id} className="form-grid" onSubmit={submit}>
        <Field label="Response draft">
          <textarea name="draft" required maxLength={1800} defaultValue={conversation.draft} />
        </Field>
        <div className="result-row">
          <button type="submit" className="btn">
            Save & mark reviewed
          </button>
          <Link className="btn outline" href="/tasks">
            View tasks
          </Link>
        </div>
        <span className="agent-tag">Draft only. Nothing is sent to customers.</span>
      </form>
    </div>
  );
}

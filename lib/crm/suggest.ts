import { classify } from "./classify";
import { addDays, DAYS_TO_REPLY, formatDate, isOverdue } from "./logic";
import type { Account, AccountSummary, Activity, Contact, EmailDraft, Suggestion, Task } from "./types";

// What the assistant answers when Claude is not available.

export type AccountRecords = { account: Account; contacts: Contact[]; activities: Activity[]; tasks: Task[] };

const QUIET_DAYS = 14;

/** Activities must be newest first. */
export function summarize({ account, contacts, activities, tasks }: AccountRecords, today: string): AccountSummary {
  const open = tasks.filter((task) => task.status !== "Completed");
  const overdue = open.filter((task) => isOverdue(task, today));
  const last = activities.at(0);
  const quiet = !last || last.date.slice(0, 10) < addDays(today, -QUIET_DAYS);

  const nextSteps: Suggestion[] = [];
  if (quiet || !open.length) {
    nextSteps.push({
      title: `Check in with ${contacts[0]?.name ?? account.name}`,
      due: addDays(today, 1),
      priority: "Medium",
      reason: quiet ? `No activity in the last ${QUIET_DAYS} days.` : "No open task is planned for this account.",
    });
  }
  return {
    summary: [
      `${account.name} (${account.region}) has ${open.length} open and ${overdue.length} overdue tasks.`,
      last ? `Last activity: ${last.type} on ${formatDate(last.date)}. ${last.note}` : "No activity yet.",
    ].join(" "),
    nextSteps,
  };
}

export const emailTemplate = (recipient: string | undefined, purpose: string): EmailDraft => ({
  subject: "Following up",
  body: `Hello${recipient ? ` ${recipient}` : ""},\n\n${purpose}\n\nKind regards,`,
});

const BULLET = /^\s*([-*•]|\d+[.)])\s+/;
const ACTION =
  /\b(will|must|needs? to|has to|have to|to-?do|follow up|send|call|prepare|schedule|confirm|review|share|envoyer|appeler|préparer|confirmer|relancer|doit)\b/i;

/** Turns bullet points, and sentences with an action word, into tasks. */
export function tasksFromNote(note: string, today: string): Suggestion[] {
  return note
    .split(/\n+/)
    .flatMap((line) => (BULLET.test(line) ? [line.replace(BULLET, "")] : line.split(/(?<=[.!?])\s+/).filter((s) => ACTION.test(s))))
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => {
      const { priority } = classify(text);
      return { title: text.slice(0, 180), due: addDays(today, DAYS_TO_REPLY[priority]), priority, reason: "Found in the note." };
    });
}

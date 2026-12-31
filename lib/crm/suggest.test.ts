import { describe, expect, it } from "vitest";
import { emailTemplate, summarize, tasksFromNote } from "./suggest";
import type { Task } from "./types";

const today = "2027-01-10";
const account = { id: "a", name: "Atlas", region: "France" };
const contacts = [{ id: "c", account: "a", name: "Alex", email: "a@example.test" }];
const task: Task = { id: "t", account: "a", title: "Call", due: "2027-01-09", status: "Open", priority: "Low" };
const activity = { id: "v", account: "a", type: "Call" as const, note: "Talked", date: "2027-01-08T09:00:00.000Z" };

describe("summarize", () => {
  it("counts open and overdue tasks", () => {
    const tasks = [task, { ...task, due: "2027-02-01" }, { ...task, status: "Completed" as const }];
    const { summary, nextSteps } = summarize({ account, contacts, tasks, activities: [activity] }, today);
    expect(summary).toContain("2 open and 1 overdue tasks");
    expect(summary).toContain("Call on 8 Jan 2027. Talked");
    expect(nextSteps).toEqual([]);
  });

  it("suggests contact when the account is quiet", () => {
    const { nextSteps } = summarize({ account, contacts, tasks: [task], activities: [] }, today);
    expect(nextSteps).toMatchObject([{ title: "Check in with Alex", due: "2027-01-11" }]);
  });
});

it("finds bullets and sentences with an action", () => {
  const tasks = tasksFromNote("Nice meeting. We will send prices.\n- Urgent: fix access\n2) Samples\nThey like blue.", today);
  expect(tasks.map(({ title, due, priority }) => [title, due, priority])).toEqual([
    ["We will send prices.", "2027-01-13", "Low"],
    ["Urgent: fix access", "2027-01-10", "High"],
    ["Samples", "2027-01-13", "Low"],
  ]);
});

it("writes a plain email", () => {
  expect(emailTemplate(undefined, "Hi there").body).toBe("Hello,\n\nHi there\n\nKind regards,");
});

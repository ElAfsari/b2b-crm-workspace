import { describe, expect, it } from "vitest";
import { addConversation, deleteRecord, logReminders, reviewConversation, saveRecord } from "./actions";
import { classify } from "./classify";
import { createSeed } from "./seed";

const now = new Date(2027, 0, 10, 12);
const seed = createSeed(now);

describe("saveRecord", () => {
  it("adds a record first and dates new activities", () => {
    const data = saveRecord(seed, "activities", { account: "a1", type: "Call", note: " Hi " }, undefined, now);
    expect(data.activities[0]).toMatchObject({ account: "a1", note: "Hi", date: now.toISOString() });
    expect(data.activities).toHaveLength(7);
  });

  it("keeps fields the form does not show when editing", () => {
    const withTask = addConversation(seed, { account: "a1", message: "Hello" }, classify, now);
    const task = withTask.tasks[0];
    const values = { account: "a2", title: "New", due: "2027-02-01", status: "Pending", priority: "High" };
    expect(saveRecord(withTask, "tasks", values, task.id).tasks[0]).toEqual({ ...task, ...values });
  });

  it("rejects missing text, unknown accounts and impossible dates", () => {
    expect(() => saveRecord(seed, "accounts", { name: " ", region: "x" })).toThrow("Company name is required");
    expect(() => saveRecord(seed, "contacts", { account: "zz", name: "x", email: "x" })).toThrow("valid account");
    const task = { account: "a1", title: "x", due: "2027-02-30", status: "Open", priority: "Low" };
    expect(() => saveRecord(seed, "tasks", task)).toThrow("valid due date");
  });
});

describe("deleteRecord", () => {
  it("protects accounts that still have records", () => {
    expect(() => deleteRecord(seed, "accounts", "a1")).toThrow("first");
    const empty = saveRecord(seed, "accounts", { name: "New", region: "FR" });
    expect(deleteRecord(empty, "accounts", empty.accounts[0].id).accounts).toHaveLength(6);
  });
});

describe("conversations", () => {
  const message = "Our delivery is delayed. Urgent update please!";
  const data = addConversation(seed, { account: "a1", message }, classify, now);

  it("creates a linked task due today and an activity", () => {
    expect(data.conversations[0]).toMatchObject({ topic: "Delivery", priority: "High", status: "Needs review" });
    expect(data.tasks[0]).toMatchObject({
      title: "Review: Delivery",
      due: "2027-01-10",
      conversation: data.conversations[0].id,
    });
    expect(data.activities[0].type).toBe("Agent");
  });

  it("saves the reviewed draft", () => {
    const reviewed = reviewConversation(data, data.conversations[0].id, "Edited");
    expect(reviewed.conversations[0]).toMatchObject({ draft: "Edited", status: "Reviewed" });
  });
});

it("logs one reminder per due task per day", () => {
  const once = logReminders(seed, now);
  expect(once.activities.slice(0, 2).map((a) => a.note)).toEqual([
    "Reminder: Send meeting summary is overdue",
    "Reminder: Confirm next meeting is due today",
  ]);
  expect(logReminders(once, now).activities).toHaveLength(once.activities.length);
  expect(logReminders(once, new Date(2027, 0, 11, 12)).activities.length).toBeGreaterThan(once.activities.length);
});

describe("classify", () => {
  it.each([
    ["Could you share your latest product catalogue?", "Product enquiry", "Low", false],
    ["There is an error with our invoice. Please help.", "Billing", "Medium", true],
    ["We value this partnership", "General enquiry", "Low", false],
    ["Do you sell accessories?", "General enquiry", "Low", false],
    ["Notre livraison est en retard", "Delivery", "Medium", false],
    ["Le compte est bloqué", "General enquiry", "High", true],
    ["We need a refund", "Returns & refunds", "Medium", true],
  ])("%s", (message, topic, priority, escalation) => {
    expect(classify(message)).toMatchObject({ topic, priority, escalation });
  });
});

import { describe, expect, it } from "vitest";
import { addDays, filterTasks, initials, isOverdue, isValidDate, localToday, parseStored, searchRecords } from "./logic";
import { createSeed } from "./seed";
import type { Task } from "./types";

const seed = createSeed(new Date(2027, 0, 10, 12));

const task: Task = { id: "x", account: "a1", title: "T", due: "2027-01-10", status: "Open", priority: "High" };

describe("dates", () => {
  it("uses the local calendar day", () => {
    expect(localToday(new Date(2027, 0, 5, 0, 30))).toBe("2027-01-05");
    expect(localToday(new Date(2027, 0, 5, 23, 30))).toBe("2027-01-05");
  });

  it("adds days across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("rejects impossible or badly written dates", () => {
    expect(isValidDate("2028-02-29")).toBe(true);
    expect(isValidDate("2027-02-29")).toBe(false);
    expect(isValidDate("2027-1-5")).toBe(false);
  });

  it("is overdue only after the due day and while unfinished", () => {
    expect(isOverdue(task, "2027-01-10")).toBe(false);
    expect(isOverdue(task, "2027-01-11")).toBe(true);
    expect(isOverdue({ ...task, status: "Completed" }, "2027-01-11")).toBe(false);
  });
});

describe("searching and filtering", () => {
  it("matches a task by its account's name", () => {
    expect(searchRecords(seed, "tasks", " atlas ").map((t) => t.id)).toEqual(["t1"]);
  });

  it("does not match internal ids", () => {
    expect(searchRecords(seed, "contacts", "c3")).toEqual([]);
  });

  it("combines status and priority", () => {
    const tasks: Task[] = [task, { ...task, id: "y", priority: "Low" }, { ...task, id: "z", due: "2027-02-01" }];
    expect(filterTasks(tasks, "Overdue", "High", "2027-01-20").map((t) => t.id)).toEqual(["x"]);
    expect(filterTasks(tasks, "", "", "2027-01-20")).toHaveLength(3);
  });
});

describe("parseStored", () => {
  it("upgrades V2 tasks", () => {
    const old = { ...seed, tasks: [{ id: "t", account: "a1", title: "T", due: "2027-01-01", done: true }] };
    expect(parseStored(JSON.stringify(old))?.tasks[0]).toEqual({
      id: "t", account: "a1", title: "T", due: "2027-01-01", status: "Completed", priority: "Medium",
    });
  });

  it("adds conversations to V3 data", () => {
    const { conversations, ...v3 } = seed;
    expect(parseStored(JSON.stringify(v3))).toEqual({ ...v3, conversations });
  });

  it("rejects unusable data", () => {
    expect(parseStored(null)).toBeNull();
    expect(parseStored("{bad")).toBeNull();
    expect(parseStored('{"accounts":[]}')).toBeNull();
  });
});

it("builds initials from the first two words", () => {
  expect(initials("Hudson & Vale")).toBe("H&");
  expect(initials("Atlas")).toBe("A");
});

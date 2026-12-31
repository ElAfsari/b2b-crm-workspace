import { expect, it } from "vitest";
import { axisTop } from "../../components/Columns";
import { activitiesByWeek, dealStats, moveTo, valueByMonth } from "./deals";
import type { Deal, Stage } from "./types";

const today = "2027-01-10"; // A Sunday.
const deal = (stage: Stage, value: number, close = today): Deal => ({ id: "d", account: "a", title: "T", value, stage, close });

it("sums the pipeline and weighs it by stage", () => {
  const stats = dealStats([deal("Lead", 1000), deal("Negotiation", 1000), deal("Won", 500), deal("Lost", 900)]);
  expect(stats).toMatchObject({ open: 2000, openCount: 2, forecast: 850, won: 500, winRate: 0.5 });
  expect(dealStats([]).winRate).toBeNull();
});

it("dates a deal today when it closes, and only then", () => {
  expect(moveTo(deal("Lead", 1, "2027-03-01"), "Won", today)).toEqual({ stage: "Won", close: today });
  expect(moveTo(deal("Won", 1), "Lost", today)).toEqual({ stage: "Lost" });
  expect(moveTo(deal("Won", 1), "Lead", today)).toEqual({ stage: "Lead" });
});

it("groups value by month across a new year, without lost deals", () => {
  const months = valueByMonth([deal("Won", 5, "2026-11-30"), deal("Lead", 7), deal("Lost", 9), deal("Lead", 3, "2027-05-01")], today);
  expect(months.map(({ label }) => label)).toEqual(["Nov 26", "Dec 26", "Jan 27", "Feb 27", "Mar 27", "Apr 27"]);
  expect(months.map(({ won, open }) => won + open)).toEqual([5, 0, 7, 0, 0, 0]);
});

it("counts activities in weeks that start on Monday", () => {
  const at = (date: string) => ({ id: "v", account: "a", type: "Call" as const, note: "", date: new Date(`${date}T12:00:00`).toISOString() });
  const weeks = activitiesByWeek([at("2027-01-04"), at("2027-01-10"), at("2027-01-03"), at("2026-01-01")], today);
  expect(weeks).toHaveLength(8);
  expect(weeks.slice(-2)).toEqual([{ label: "28 Dec", count: 1 }, { label: "4 Jan", count: 2 }]);
});

it("picks round axis ends", () => {
  expect([0, 2, 3, 11, 84000, 100000].map(axisTop)).toEqual([2, 2, 4, 20, 100000, 100000]);
});

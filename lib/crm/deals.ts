import { addDays, localToday } from "./logic";
import { STAGES, type Activity, type Deal, type Stage } from "./types";

/** The usual chance that a deal in each stage is won, used for the forecast. */
export const WIN_CHANCE: Record<Stage, number> = {
  Lead: 0.1,
  Qualified: 0.3,
  Proposal: 0.5,
  Negotiation: 0.75,
  Won: 1,
  Lost: 0,
};

export const isClosed = (stage: Stage) => stage === "Won" || stage === "Lost";
export const OPEN_STAGES = STAGES.filter((stage) => !isClosed(stage));

const euros = new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const shortEuros = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "EUR",
  notation: "compact",
  maximumFractionDigits: 1,
});
export const formatMoney = (value: number) => euros.format(value);
/** For tight spaces: €12.5K. */
export const formatMoneyShort = (value: number) => shortEuros.format(value);

export const total = (deals: Deal[]) => deals.reduce((sum, deal) => sum + deal.value, 0);

/** The change that moves a deal to a stage. Closing a deal dates it today. */
export const moveTo = (deal: Deal, stage: Stage, today = localToday()): Partial<Deal> =>
  isClosed(stage) && !isClosed(deal.stage) ? { stage, close: today } : { stage };

export function dealStats(deals: Deal[]) {
  const open = deals.filter((deal) => !isClosed(deal.stage));
  const won = deals.filter((deal) => deal.stage === "Won");
  const closed = deals.length - open.length;
  return {
    open: total(open),
    openCount: open.length,
    forecast: Math.round(open.reduce((sum, deal) => sum + deal.value * WIN_CHANCE[deal.stage], 0)),
    won: total(won),
    wonCount: won.length,
    closedCount: closed,
    /** Share of closed deals that were won, or null before any deal is closed. */
    winRate: closed ? won.length / closed : null,
  };
}

/** Won and open value by close month: two months back to three ahead. Lost deals are left out. */
export function valueByMonth(deals: Deal[], today = localToday()) {
  const [year, month] = today.split("-").map(Number);
  return [-2, -1, 0, 1, 2, 3].map((offset) => {
    const first = new Date(Date.UTC(year, month - 1 + offset, 1));
    const key = first.toISOString().slice(0, 7);
    const inMonth = deals.filter((deal) => deal.close.startsWith(key));
    return {
      label: first.toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }),
      won: total(inMonth.filter((deal) => deal.stage === "Won")),
      open: total(inMonth.filter((deal) => !isClosed(deal.stage))),
    };
  });
}

/** How many activities were logged in each of the last eight weeks, which start on Monday. */
export function activitiesByWeek(activities: Activity[], today = localToday()) {
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const monday = addDays(today, -weekday);
  const days = activities.map((activity) => localToday(new Date(activity.date)));
  return Array.from({ length: 8 }, (_, index) => {
    const start = addDays(monday, (index - 7) * 7);
    const end = addDays(start, 7);
    return {
      label: new Date(`${start}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
      count: days.filter((day) => day >= start && day < end).length,
    };
  });
}

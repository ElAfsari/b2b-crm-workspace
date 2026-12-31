"use client";

import { useState } from "react";
import { Columns } from "./Columns";
import { Empty, Hero, Kpis, Panel } from "./ui";
import { activitiesByWeek, dealStats, formatMoney, formatMoneyShort, OPEN_STAGES, total, valueByMonth, WIN_CHANCE } from "@/lib/crm/deals";
import { useCrm } from "@/lib/crm/store";
import { PRIORITIES, STATUSES, type CrmData } from "@/lib/crm/types";

const BLUE = "#1877f2";
const GREEN = "#16774a";

export function Analytics() {
  const all = useCrm();
  const [account, setAccount] = useState("");
  // An account can be deleted in another tab while it is chosen here.
  const chosen = all.accounts.some(({ id }) => id === account) ? account : "";
  const { deals, activities, tasks, conversations } = forAccount(all, chosen);
  const stats = dealStats(deals);
  const topics = conversations.map((conversation) => conversation.topic);

  return (
    <>
      <Hero title="Analytics dashboard" text="Follow the pipeline, revenue, activity and workload." />
      <div className="tools">
        <select aria-label="Account filter" value={chosen} onChange={(e) => setAccount(e.target.value)}>
          <option value="">All accounts</option>
          {all.accounts.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div className="stats">
        <Tile label="Open pipeline" value={formatMoney(stats.open)} hint={`${stats.openCount} open deals`} />
        <Tile label="Forecast" value={formatMoney(stats.forecast)} hint="Open value × chance of each stage" />
        <Tile label="Won" value={formatMoney(stats.won)} hint={`${stats.wonCount} deals, all time`} />
        <Tile
          label="Win rate"
          value={stats.winRate === null ? "–" : `${Math.round(100 * stats.winRate)}%`}
          hint={`Of ${stats.closedCount} closed deals`}
        />
      </div>
      <div className="cols">
        <Panel title="Deal value by month" sub="By close date. Lost deals are left out.">
          <Columns
            title="Deal value by month"
            series={[
              { name: "Won", color: GREEN },
              { name: "Open", color: BLUE },
            ]}
            groups={valueByMonth(deals).map(({ label, won, open }) => ({ label, values: [won, open] }))}
            format={formatMoney}
            formatShort={formatMoneyShort}
          />
        </Panel>
        <Panel title="Activities per week" sub="The last eight weeks, by the Monday each starts on">
          <Columns
            title="Activities per week"
            series={[{ name: "Activities", color: BLUE }]}
            groups={activitiesByWeek(activities).map(({ label, count }) => ({ label, values: [count] }))}
          />
        </Panel>
        <Panel title="Pipeline by stage" sub="Value of open deals, with each stage's usual chance of winning">
          <Bars
            rows={OPEN_STAGES.map((stage) => {
              const value = total(deals.filter((deal) => deal.stage === stage));
              return { label: `${stage} · ${100 * WIN_CHANCE[stage]}%`, value, text: formatMoneyShort(value) };
            })}
            scale="largest"
          />
        </Panel>
        <Panel title="Task status" sub="All tasks">
          <Bars rows={countEach(STATUSES, tasks.map((task) => task.status))} />
        </Panel>
        <Panel title="Task priority" sub="All tasks">
          <Bars rows={countEach(PRIORITIES, tasks.map((task) => task.priority))} />
        </Panel>
        <Panel title="Request categories" sub="All classified messages">
          {topics.length ? (
            <Bars rows={countEach([...new Set(topics)], topics)} />
          ) : (
            <Empty>No conversations processed yet.</Empty>
          )}
        </Panel>
        <Panel title="Agent performance" sub="Recorded workflow outcomes">
          <div className="panel-body">
            <Kpis
              items={[
                ["Processed", conversations.length],
                ["Escalated", conversations.filter((c) => c.escalation).length],
                ["Reviewed", conversations.filter((c) => c.status === "Reviewed").length],
              ]}
            />
          </div>
        </Panel>
      </div>
    </>
  );
}

function forAccount(data: CrmData, account: string) {
  const pick = <T extends { account: string }>(records: T[]) =>
    account ? records.filter((record) => record.account === account) : records;
  return {
    deals: pick(data.deals),
    activities: pick(data.activities),
    tasks: pick(data.tasks),
    conversations: pick(data.conversations),
  };
}

const Tile = ({ label, value, hint }: { label: string; value: string; hint: string }) => (
  <div className="stat">
    <div className="stat-top">{label}</div>
    <strong>{value}</strong>
    <small>{hint}</small>
  </div>
);

type Row = { label: string; value: number; text: string };

const countEach = (labels: readonly string[], values: string[]): Row[] =>
  labels.map((label) => {
    const value = values.filter((other) => other === label).length;
    return { label, value, text: String(value) };
  });

/** One bar per row, as a share of all rows together or of the largest one. */
function Bars({ rows, scale = "total" }: { rows: Row[]; scale?: "total" | "largest" }) {
  const values = rows.map(({ value }) => value);
  const full = scale === "total" ? values.reduce((sum, value) => sum + value, 0) : Math.max(...values);
  return (
    <div className="panel-body">
      {rows.map(({ label, value, text }) => (
        <div className="chart-row" key={label}>
          <span>{label}</span>
          <div className="bar">
            <div style={{ width: `${full ? (100 * value) / full : 0}%` }} />
          </div>
          <b>{text}</b>
        </div>
      ))}
    </div>
  );
}

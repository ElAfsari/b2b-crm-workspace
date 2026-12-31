"use client";

import { Empty, Hero, Kpis, Panel, Stats } from "./ui";
import { useCrm } from "@/lib/crm/store";
import { PRIORITIES, STATUSES } from "@/lib/crm/types";

export function Analytics() {
  const data = useCrm();
  const { tasks, conversations } = data;
  const topics = conversations.map((conversation) => conversation.topic);

  return (
    <>
      <Hero
        title="Operations analytics"
        text="Track task completion, priorities and agent routing outcomes."
      />
      <Stats data={data} />
      <div className="cols">
        <Panel title="Task status" sub="All tasks">
          <Bars labels={STATUSES} values={tasks.map((task) => task.status)} />
        </Panel>
        <Panel title="Task priority" sub="All tasks">
          <Bars labels={PRIORITIES} values={tasks.map((task) => task.priority)} purple />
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
        <Panel title="Request categories" sub="All classified messages">
          {topics.length ? (
            <Bars labels={[...new Set(topics)]} values={topics} />
          ) : (
            <Empty>No conversations processed yet.</Empty>
          )}
        </Panel>
      </div>
    </>
  );
}

/** One bar per label: how many of the values equal it, as a share of all values. */
function Bars({ labels, values, purple }: { labels: readonly string[]; values: string[]; purple?: boolean }) {
  return (
    <div className="panel-body">
      {labels.map((label) => {
        const count = values.filter((value) => value === label).length;
        return (
          <div className="chart-row" key={label}>
            <span>{label}</span>
            <div className={purple ? "bar purple" : "bar"}>
              <div style={{ width: `${values.length ? (100 * count) / values.length : 0}%` }} />
            </div>
            <b>{count}</b>
          </div>
        );
      })}
    </div>
  );
}

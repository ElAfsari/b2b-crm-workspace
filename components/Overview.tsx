"use client";

import Link from "next/link";
import { Empty, Hero, Kpis, Panel, Pill, Stats } from "./ui";
import { accountName, formatDate, isOverdue } from "@/lib/crm/logic";
import { useCrm } from "@/lib/crm/store";

export function Overview() {
  const data = useCrm();
  const upcoming = data.tasks
    .filter((task) => task.status !== "Completed")
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, 5);
  const recent = [...data.activities].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")).slice(0, 5);

  return (
    <>
      <Hero
        title="Business overview"
        text="Manage relationships, track conversations and stay ahead of follow-ups."
        action={<Link className="btn secondary" href="/assistant">Open AI Assistant</Link>}
      />
      <Stats data={data} />
      <div className="cols">
        <div className="stack">
          <Panel
            title="Upcoming tasks"
            sub="Prioritized follow-ups and deadlines"
            action={<Link className="btn outline sm" href="/tasks">All tasks</Link>}
          >
            <div className="table-wrap compact">
              <table>
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Priority</th>
                    <th>Due</th>
                  </tr>
                </thead>
                <tbody>
                  {upcoming.map((task) => (
                    <tr key={task.id}>
                      <td>
                        <b>{task.title}</b>
                        <br />
                        <span className="muted">{accountName(data, task.account)}</span>
                      </td>
                      <td>
                        <Pill value={task.priority} />
                      </td>
                      <td>
                        {formatDate(task.due)}
                        {isOverdue(task) && <div className="overdue">Overdue</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {upcoming.length === 0 && <Empty>All caught up.</Empty>}
            </div>
          </Panel>
          <Panel
            title="AI operations"
            sub="Analyze customer requests and create actionable follow-ups."
            action={<Link className="btn secondary sm" href="/assistant">Analyze request</Link>}
          >
            <div className="panel-body">
              <Kpis
                items={[
                  ["Conversations", data.conversations.length],
                  ["Needs review", data.conversations.filter((c) => c.status === "Needs review").length],
                  ["Agent tasks", data.tasks.filter((task) => task.conversation).length],
                ]}
              />
            </div>
          </Panel>
        </div>
        <Panel
          title="Recent activity"
          sub="Customer interactions and workflow events"
          action={<Link className="btn outline sm" href="/activities">View all</Link>}
        >
          <div className="panel-body timeline">
            {recent.map((activity) => (
              <div className="timeline-item" key={activity.id}>
                <div className="avatar">{activity.type.slice(0, 2).toUpperCase()}</div>
                <div>
                  <b>{accountName(data, activity.account)}</b>
                  <p>{activity.note}</p>
                  <p>
                    {activity.type}
                    {activity.date && ` · ${formatDate(activity.date)}`}
                  </p>
                </div>
              </div>
            ))}
            {recent.length === 0 && <Empty>No activity yet.</Empty>}
          </div>
        </Panel>
      </div>
    </>
  );
}

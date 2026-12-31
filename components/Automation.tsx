"use client";

import { Hero, Kpis, Panel } from "./ui";
import { dueTasks, localToday } from "@/lib/crm/logic";
import { saveCrm, useCrm, useCrmState } from "@/lib/crm/store";

const STEPS = [
  "Receive message",
  "Classify topic and priority",
  "Route to human review when required",
  "Create task and log CRM activity",
  "Prepare a draft for review",
];

export function Automation() {
  const data = useCrm();
  const { saving } = useCrmState();
  const due = dueTasks(data);
  const logged = due.filter((task) => task.reminded === localToday()).length;

  const run = () =>
    saveCrm<{ count: number }>("POST", "reminders", { today: localToday() }, ({ count }) =>
      count ? `${count} reminder(s) logged` : "No new reminders needed today",
    );

  return (
    <>
      <Hero title="Workflow automation" text="Run operational rules and log follow-up reminders." />
      <div className="cols">
        <Panel title="Follow-up reminders" sub="Runs on demand; no scheduled external messaging.">
          <div className="panel-body">
            <Kpis
              items={[
                ["Due or overdue", due.length],
                ["Logged today", logged],
              ]}
            />
            <p className="sub reminder-note">
              Finds open tasks that are due today or overdue and logs one reminder activity per task per day.
            </p>
            <button className="btn" onClick={run} disabled={saving}>
              Run reminder workflow
            </button>
          </div>
        </Panel>
        <Panel title="Request processing" sub="Active when a request is submitted">
          <div className="panel-body timeline">
            {STEPS.map((step, index) => (
              <div className="timeline-item" key={step}>
                <div className="avatar">{index + 1}</div>
                <div>
                  <b>{step}</b>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </>
  );
}

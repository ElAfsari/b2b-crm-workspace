"use client";

import { Hero, Kpis, Panel } from "./ui";
import { dueTasks, logReminders } from "@/lib/crm/actions";
import { localToday } from "@/lib/crm/logic";
import { updateCrm, useCrm } from "@/lib/crm/store";

const STEPS = [
  "Receive message",
  "Classify topic and priority",
  "Route to human review when required",
  "Create task and log CRM activity",
  "Prepare a draft for review",
];

export function Automation() {
  const data = useCrm();
  const due = dueTasks(data);
  const logged = due.filter((task) => task.reminded === localToday()).length;
  const remaining = due.length - logged;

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
            <button
              className="btn"
              onClick={() =>
                updateCrm(
                  (current) => logReminders(current),
                  remaining ? `${remaining} reminder(s) logged` : "No new reminders needed today",
                )
              }
            >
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

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Hero, Panel } from "@/components/ui";
import { AgentAccess, Approvals } from "@/components/Agents";
import { agentSkill, skills, type Skill } from "@/lib/crm/operations";
import { loadCrm } from "@/lib/crm/store";
import type { hub } from "@/lib/server/operations";
import "./operations.css";

/** As JSON carries it: dates are text. `key` is a new agent key, shown once. */
type Json<T> = T extends Date ? string : T extends object ? { [K in keyof T]: Json<T[K]> } : T;
export type Report = Json<Awaited<ReturnType<typeof hub>>> & { key?: string };

const about = (skill: Skill) => skill === "followups" ? agentSkill : skills[skill];
const usd = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 });
const ratio = (n: number, d: number) => d ? Math.round(100 * n / d) + "%" : "—";

export default function Hub() {
  const [data, setData] = useState<Report>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function load(body?: object) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/operations", body ? {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      } : {});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setData(result);
      if (!body) return;
      setMessage("Saved");
      // An approved proposal adds a task.
      if ("action" in body && body.action === "decide") await loadCrm();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load operations");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => { void load(); }, []);

  const heading = <Hero title="AI Operations Hub" text="Monitor usage and manage how your workspace uses Claude."
    action={<button className="btn" disabled={busy} onClick={() => load()}>Refresh</button>} />;
  if (!data) return <>{heading}<p role="status">{message || "Loading…"}</p></>;
  const { policy, agents, metrics, baseline, runs, claude, spend, alert } = data;
  const library = agents.flatMap(({ skill, ...usage }) => skill === "followups" ? [] : [{ skill, ...usage }]);
  const followups = agents.find(({ skill }) => skill === "followups")!;
  const locked = policy.classification === "Restricted";
  const indicators = [
    ["Tasks completed", "completed", "tasks"],
    ["Conversations reviewed", "reviewed", "conversations"],
  ] as const;
  return <div className="ops">
    {heading}
    <Panel title="Usage and cost" sub={(data.sample ? "Sample data, plus what you do in this demo · " : "") + data.month + " · Month to date, UTC"}>
      <div className="ops-grid panel-body">
        <div>Estimated spend<strong>{usd(spend)}</strong>
          <progress aria-label="Budget used" value={spend} max={policy.budget} />
          <div role="status" className={alert !== "Within budget" ? "warning" : ""}>{alert} · {usd(policy.budget)} alert budget</div>
        </div>
        <div>Claude adoption<strong>{ratio(claude, runs)}</strong>{claude} Claude · {runs - claude} rules</div>
        <div>Skills using Claude<strong>{agents.filter(a => a.claude).length} / {agents.length}</strong>{runs} total runs</div>
      </div>
    </Panel>
    <Approvals proposals={data.proposals} busy={busy} onDecide={(id, approve) => load({ action: "decide", id, approve })} />
    <Panel title="Productivity" sub={baseline ? "Frozen " + new Date(baseline.at).toLocaleString() : "Freeze current counts once to compare future progress."}
      action={!baseline && <button className="btn" disabled={busy} onClick={() => {
        if (confirm("Freeze these KPIs permanently for your workspace?")) load({ action: "freeze" });
      }}>Freeze baseline</button>}>
      <div className="ops-grid panel-body">{indicators.map(([label, key, total]) =>
        <div key={key}>{label}<strong>{metrics[key]} / {metrics[total]} · {ratio(metrics[key], metrics[total])}</strong>
          {baseline && <>Frozen · {baseline.metrics[key]} / {baseline.metrics[total]} · {ratio(baseline.metrics[key], baseline.metrics[total])}</>}
        </div>)}</div>
    </Panel>
    <Panel title="Agent registry" sub="Effective routing before demo, availability and daily quota checks">
      <div className="ops-grid panel-body">
        {["Sales assistant", "Conversation agent"].map((name, i) => {
          const assigned = library.filter(a => (a.skill === "triage") === Boolean(i));
          const enabled = assigned.filter(a => policy.classification !== "Restricted" && !policy.local.includes(a.skill));
          return <div key={name}><strong>{name}</strong>
            <div>{assigned.map(a => skills[a.skill][0]).join(" · ")}</div>
            <div>{enabled.length} of {assigned.length} skills allowed to use Claude</div>
            {i ? (policy.reviewAll ? "All drafts require review" : "Escalations require review") : "Suggestions only · Human approval to create tasks"}
          </div>;
        })}
        <div><strong>Deal follow-up agent</strong>
          <div>Python · connects over MCP · {followups.runs} runs</div>
          <div>{locked ? "Blocked from customer records" : "Reads deals and account history"}</div>
          Its key decides what it may do
        </div>
      </div>
    </Panel>
    <AgentAccess keys={data.keys} created={data.key} busy={busy} onCreate={(name, level) => load({ action: "createKey", name, level })}
      onRevoke={id => load({ action: "revokeKey", id })} />
    <form key={JSON.stringify(policy)} onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      load({ classification: fields.get("classification"), local: fields.getAll("local"),
        reviewAll: fields.has("review"), budget: Number(fields.get("budget")) });
    }}>
      <Panel title="Skills library" sub="Choose local rules for individual skills. Open a skill to use it in the CRM.">
        {library.map(({ skill, runs, claude, cost, input, output }) => {
          const [name, description] = about(skill);
          return <div className="ops-row" key={skill}>
            <div><Link href={`/assistant?skill=${skill}`}>{name} ↗</Link><div>{description}</div></div>
            <div>{claude} Claude · {runs - claude} rules · {usd(cost / 1e6)}
              <div>{input} input / {output} output tokens</div></div>
            <label><input type="checkbox" name="local" value={skill} defaultChecked={policy.local.includes(skill)} /> Local only</label>
          </div>;
        })}
        <div className="ops-row">
          <div><b>{about("followups")[0]}</b><div>{about("followups")[1]}</div></div>
          <div>{followups.claude} Claude · {followups.runs - followups.claude} rules · {usd(followups.cost / 1e6)}
            <div>{followups.input} input / {followups.output} output tokens</div></div>
          <div>Runs outside the app</div>
        </div>
      </Panel>
      <Panel title="Governance" sub="Restricted data stays local across all skills, and agents cannot read customer records. Internal data may go to Claude.">
        <div className="ops-grid panel-body">
          <label>Data classification<select name="classification" defaultValue={policy.classification}>
            <option>Internal</option><option>Restricted</option></select></label>
          <label>Monthly alert budget (USD)<input name="budget" required type="number" min=".01" max="1000000" step=".01" defaultValue={policy.budget} /></label>
          <label><input type="checkbox" name="review" defaultChecked={policy.reviewAll} /> Require human review for every new conversation</label>
        </div>
        <div className="panel-body">Alerts at 80% and 100% do not block calls. Estimates use the list price of the model that answered. Demo sessions always use rules.
          <p><button className="btn" disabled={busy}>Save settings</button> <Link href="/conversations">Review conversations →</Link></p>
        </div>
      </Panel>
    </form>
    <div role="status">{message}</div>
    <Panel title="MCP server" sub="Tools for agents with a key">
      <div className="panel-body"><code>POST /api/mcp</code> · <code>operations_report</code> returns aggregate metrics without customer records.
        With a key, agents also get <code>list_open_deals</code>, <code>account_history</code>, <code>record_run</code> and, if their access level allows it, <code>propose_task</code>.</div>
    </Panel>
  </div>;
}

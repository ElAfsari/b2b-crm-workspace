import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import type { CrmData } from "@/lib/crm/types";

const tone = (value: string) => value.toLowerCase().replaceAll(" ", "-");

export function Hero({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="hero">
      <div>
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      {action}
    </div>
  );
}

type PanelProps = { title: string; sub?: string; action?: ReactNode; children: ReactNode };

export function Panel({ title, sub, action, children }: PanelProps) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>{title}</h2>
          {sub && <p className="sub">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export const Pill = ({ value }: { value: string }) => <span className={`pill ${tone(value)}`}>{value}</span>;

export const Empty = ({ children }: { children: ReactNode }) => <div className="empty">{children}</div>;

export function Kpis({ items }: { items: [label: string, value: number][] }) {
  return (
    <div className="kpi-row">
      {items.map(([label, value]) => (
        <div className="kpi" key={label}>
          <b>{value}</b>
          <small>{label}</small>
        </div>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field-label">
      {label}
      {children}
    </label>
  );
}

export function Options({ values }: { values: readonly string[] }) {
  return values.map((value) => (
    <option key={value} value={value}>
      {value || "All"}
    </option>
  ));
}

/** A select coloured by its current value. */
export function ToneSelect({ values, value, ...props }: { values: readonly string[]; value: string } & ComponentProps<"select">) {
  return (
    <select className={`choice ${tone(value)}`} value={value} {...props}>
      <Options values={values} />
    </select>
  );
}

export function AccountSelect({ accounts, ...props }: { accounts: CrmData["accounts"] } & ComponentProps<"select">) {
  return (
    <select name="account" required {...props}>
      <option value="">Select account</option>
      {accounts.map((account) => (
        <option key={account.id} value={account.id}>
          {account.name}
        </option>
      ))}
    </select>
  );
}

export function Stats({ data }: { data: CrmData }) {
  const open = data.tasks.filter((task) => task.status !== "Completed").length;
  const stats: [string, number, IconName, string][] = [
    ["Accounts", data.accounts.length, "accounts", "Partner companies"],
    ["Contacts", data.contacts.length, "contacts", "Business relationships"],
    ["Activities", data.activities.length, "activities", "Recorded interactions"],
    ["Open tasks", open, "tasks", "Awaiting follow-up"],
  ];
  return (
    <div className="stats">
      {stats.map(([label, count, icon, hint]) => (
        <div className="stat" key={label}>
          <div className="stat-top">
            {label}
            <span className="mini">
              <Icon name={icon} />
            </span>
          </div>
          <strong>{count}</strong>
          <small>{hint}</small>
        </div>
      ))}
    </div>
  );
}

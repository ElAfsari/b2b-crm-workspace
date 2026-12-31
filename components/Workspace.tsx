"use client";

import { useState } from "react";
import { QuickActions } from "./QuickActions";
import { Records, type TaskFilters } from "./Records";
import { resetCrm, useCrmData } from "@/lib/crm/store";
import { TABS, type Tab } from "@/lib/crm/types";

const NO_FILTERS: TaskFilters = { status: "", priority: "" };

export function Workspace() {
  const data = useCrmData();
  const [tab, setTab] = useState<Tab>("accounts");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);

  /** Shows a tab with nothing hidden, so a record that was just saved is visible. */
  function reveal(next: Tab) {
    setTab(next);
    setQuery("");
    setFilters(NO_FILTERS);
  }

  const stats = [
    ["Accounts", data.accounts.length, "Partner companies"],
    ["Contacts", data.contacts.length, "Business relationships"],
    ["Activities", data.activities.length, "Recorded interactions"],
    ["Open tasks", data.tasks.filter((t) => t.status !== "Completed").length, "Awaiting follow-up"],
  ] as const;

  return (
    <>
      <div className="stats">
        {stats.map(([label, count, hint]) => (
          <div className="stat" key={label}>
            {label}
            <b>{count}</b>
            <small>{hint}</small>
          </div>
        ))}
      </div>
      <nav>
        {TABS.map((name) => (
          <button
            key={name}
            className={name === tab ? undefined : "secondary"}
            aria-pressed={name === tab}
            onClick={() => setTab(name)}
          >
            {name[0].toUpperCase() + name.slice(1)}
          </button>
        ))}
      </nav>
      <section className="panel">
        <input
          id="search"
          placeholder="Search accounts, contacts, activities or tasks"
          aria-label="Search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Records data={data} tab={tab} query={query} filters={filters} onFilters={setFilters} />
      </section>
      <h2>Quick actions</h2>
      <QuickActions accounts={data.accounts} onSaved={reveal} />
      <footer>
        Local browser prototype. No Salesforce connection, authentication or real customer data.{" "}
        <button
          className="secondary"
          onClick={() => {
            if (!confirm("Reset synthetic demo records?")) return;
            resetCrm();
            reveal("accounts");
          }}
        >
          Reset demo data
        </button>
      </footer>
    </>
  );
}

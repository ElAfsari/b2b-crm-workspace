"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { Panel } from "./ui";
import { authClient } from "@/lib/auth-client";
import { DEMO_DAYS } from "@/lib/demo";
import { loadCrm, saveCrm, useCrmState } from "@/lib/crm/store";
import { notify, useToast } from "@/lib/toast";

type Item = { href: string; label: string; icon: IconName };

const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: "Workspace",
    items: [
      { href: "/", label: "Overview", icon: "overview" },
      { href: "/accounts", label: "Accounts", icon: "accounts" },
      { href: "/contacts", label: "Contacts", icon: "contacts" },
      { href: "/deals", label: "Deals", icon: "deals" },
      { href: "/activities", label: "Activities", icon: "activities" },
      { href: "/tasks", label: "Tasks", icon: "tasks" },
    ],
  },
  {
    label: "AI Operations",
    items: [
      { href: "/operations", label: "Operations Hub", icon: "analytics" },
      { href: "/assistant", label: "AI Assistant", icon: "assistant" },
      { href: "/conversations", label: "Conversations", icon: "conversations" },
      { href: "/automation", label: "Automation", icon: "automation" },
      { href: "/analytics", label: "Analytics", icon: "analytics" },
    ],
  },
];

export function Shell({ userName, demo, children }: { userName: string; demo: boolean; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { data, error, saving } = useCrmState();
  const toast = useToast();
  const isActive = ({ href }: Item) => (href === "/" ? path === "/" : path.startsWith(href));
  const active = GROUPS.flatMap((group) => group.items).find(isActive);

  async function reset() {
    if (!confirm("Reset all records to the original synthetic demo data?")) return;
    if (await saveCrm("POST", "reset", undefined, "Demo data reset")) router.push("/");
  }

  async function signOut() {
    const { error: failed } = await authClient.signOut().catch(() => ({ error: true }));
    if (failed) return notify("Could not sign out. Please try again.", true);
    // A full page load, so this user's data does not stay in memory.
    window.location.assign("/login");
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="mark">C</div>
          <div>
            <strong>CRM Workspace</strong>
            <small>Product Lab · V5</small>
          </div>
        </div>
        <nav>
          {GROUPS.map((group) => [
            <div className="nav-label" key={group.label}>
              {group.label}
            </div>,
            ...group.items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={isActive(item) ? "nav active" : "nav"}
                aria-current={isActive(item) ? "page" : undefined}
                aria-label={item.label}
                title={item.label}
              >
                <Icon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            )),
          ])}
        </nav>
        <div className="sidebar-bottom">
          <b>Ellie Afsari</b>
          Independent product prototype
          <br />
          Synthetic data only
        </div>
      </aside>
      <main className="main">
        <div className="topbar">
          <div className="crumb">
            Workspace / <b>{active?.label}</b>
          </div>
          <div className={error ? "sync offline" : "sync"}>
            <i />
            <span>{error ? "Not connected" : saving ? "Saving…" : data ? "Saved to database" : "Connecting…"}</span>
          </div>
          <div className="user">
            <b>{userName}</b>
            <button className="btn outline sm" onClick={signOut}>
              Sign out
            </button>
          </div>
        </div>
        {data ? (
          children
        ) : error ? (
          <Panel title="Unable to load the workspace" sub={error}>
            <div className="panel-body">
              <button className="btn" onClick={() => loadCrm()}>
                Try again
              </button>
            </div>
          </Panel>
        ) : (
          <div className="loading">Loading workspace…</div>
        )}
        <footer>
          <span>
            Independent CRM concept · No real customer data
            {demo && ` · This demo is deleted after ${DEMO_DAYS} days`}
          </span>
          <button className="btn outline sm" onClick={reset} disabled={saving}>
            Reset demo data
          </button>
        </footer>
      </main>
      <div role="status">
        {toast && (
          <div id="toast" className={toast.error ? "error" : undefined}>
            {toast.text}
          </div>
        )}
      </div>
    </div>
  );
}

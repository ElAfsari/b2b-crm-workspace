"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { createSeed } from "@/lib/crm/seed";
import { updateCrm, useCrmReady } from "@/lib/crm/store";
import { useToast } from "@/lib/toast";

type Item = { href: string; label: string; icon: IconName };

const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: "Workspace",
    items: [
      { href: "/", label: "Overview", icon: "overview" },
      { href: "/accounts", label: "Accounts", icon: "accounts" },
      { href: "/contacts", label: "Contacts", icon: "contacts" },
      { href: "/activities", label: "Activities", icon: "activities" },
      { href: "/tasks", label: "Tasks", icon: "tasks" },
    ],
  },
  {
    label: "AI Operations",
    items: [
      { href: "/assistant", label: "AI Assistant", icon: "assistant" },
      { href: "/conversations", label: "Conversations", icon: "conversations" },
      { href: "/automation", label: "Automation", icon: "automation" },
      { href: "/analytics", label: "Analytics", icon: "analytics" },
    ],
  },
];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const ready = useCrmReady();
  const toast = useToast();
  const isActive = ({ href }: Item) => (href === "/" ? path === "/" : path.startsWith(href));
  const active = GROUPS.flatMap((group) => group.items).find(isActive);

  function reset() {
    if (!confirm("Reset all records to the original synthetic demo data?")) return;
    updateCrm(() => createSeed(), "Demo data reset");
    router.push("/");
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="mark">C</div>
          <div>
            <strong>CRM Workspace</strong>
            <small>Product Lab · V4</small>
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
          <div className="sync">
            <i />
            <span>Saved in this browser</span>
          </div>
        </div>
        {ready ? children : <div className="loading">Loading workspace…</div>}
        <footer>
          <span>Independent CRM concept · No real customer data</span>
          <button className="btn outline sm" onClick={reset}>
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

import type { ReactNode } from "react";

const PATHS = {
  overview: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  accounts: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M9 7h1m4 0h1M9 11h1m4 0h1M10 21v-5h4v5" />
    </>
  ),
  contacts: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20v-2a6 6 0 0112 0v2m1-15a3 3 0 010 6m2 3a5 5 0 013 5" />
    </>
  ),
  deals: (
    <>
      <path d="M4 5h16M7 10h10M9 15h6M11 20h2" />
    </>
  ),
  activities: (
    <>
      <path d="M3 12h4l3-7 4 14 3-7h4" />
    </>
  ),
  tasks: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="m8 10 2 2 5-5M8 16h8" />
    </>
  ),
  assistant: (
    <>
      <rect x="4" y="6" width="16" height="14" rx="3" />
      <path d="M12 2v4M9 12h.01M15 12h.01M8 16h8M2 12h2m16 0h2" />
    </>
  ),
  conversations: (
    <>
      <path d="M21 11a8 8 0 01-8 8H5l-3 3 1-7a8 8 0 018-12h2a8 8 0 018 8Z" />
    </>
  ),
  automation: (
    <>
      <path d="m13 2-9 12h7l-1 8 10-12h-8z" />
    </>
  ),
  analytics: (
    <>
      <path d="M4 20V4m0 16h17M9 16v-5m5 5V7m5 9v-9" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}

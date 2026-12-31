import { isValidDate } from "../crm/logic";
import { ACTIVITY_TYPES, PRIORITIES, STATUSES, type Tab } from "../crm/types";

/** A problem the caller can fix. Its message is returned to them. */
export class CrmError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export type Body = Record<string, unknown>;
type Check = (value: unknown) => string;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

const text =
  (label: string, max: number): Check =>
  (value) => {
    const trimmed = typeof value === "string" ? value.trim() : "";
    if (!trimmed) throw new CrmError(`${label} is required`);
    if (trimmed.length > max) throw new CrmError(`${label} can have at most ${max} characters`);
    return trimmed;
  };

const oneOf =
  (label: string, allowed: readonly string[]): Check =>
  (value) => {
    if (!allowed.includes(value as string)) throw new CrmError(`${label} must be one of: ${allowed.join(", ")}`);
    return value as string;
  };

const email: Check = (value) => {
  const address = text("Email", 160)(value);
  if (!/^\S+@\S+$/.test(address)) throw new CrmError("Enter a valid email");
  return address;
};

const day: Check = (value) => {
  if (typeof value !== "string" || !isValidDate(value)) throw new CrmError("Enter a valid date as YYYY-MM-DD");
  return value;
};

export const account: Check = (value) => {
  if (!isId(value)) throw new CrmError("Select a valid account");
  return value;
};

export const message = text("Message", 2500);
export const draft = text("Draft", 1800);
export const purpose = text("Purpose", 1200);
export const note = text("Notes", 5000);

const FIELDS: Record<Tab, Record<string, Check>> = {
  accounts: { name: text("Company name", 120), region: text("Region", 80) },
  contacts: { account, name: text("Contact name", 120), email },
  activities: { account, type: oneOf("Type", ACTIVITY_TYPES), note: text("Notes", 1200) },
  tasks: {
    account,
    title: text("Task title", 180),
    due: day,
    status: oneOf("Status", STATUSES),
    priority: oneOf("Priority", PRIORITIES),
  },
};

/** The fields of a new record. All are required; anything else in the body is ignored. */
export function newRecord(tab: Tab, body: Body): Record<string, string> {
  return Object.fromEntries(Object.entries(FIELDS[tab]).map(([key, check]) => [key, check(body[key])]));
}

/** Only the fields the caller sent. */
export function recordChanges(tab: Tab, body: Body): Record<string, string> {
  const changes = Object.entries(FIELDS[tab]).filter(([key]) => key in body);
  if (!changes.length) throw new CrmError("Nothing to change");
  return Object.fromEntries(changes.map(([key, check]) => [key, check(body[key])]));
}

/** The caller's own calendar date, so "due today" follows their time zone. UTC if not sent. */
export function callerToday(body: Body): string {
  return body.today === undefined ? new Date().toISOString().slice(0, 10) : day(body.today);
}

"use client";

import type { FormEvent, ReactNode } from "react";
import { Choices } from "./Choices";
import { updateCrm } from "@/lib/crm/store";
import { ACTIVITY_TYPES, PRIORITIES, STATUSES, type Account, type CrmData, type Tab } from "@/lib/crm/types";

type Props = { accounts: Account[]; onSaved: (tab: Tab) => void };

export function QuickActions({ accounts, onSaved }: Props) {
  function submit(event: FormEvent<HTMLFormElement>, tab: Tab) {
    event.preventDefault();
    const form = event.currentTarget;
    const record: Record<string, string> = { id: crypto.randomUUID() };
    for (const [key, value] of new FormData(form)) record[key] = String(value).trim();
    if (Object.values(record).some((value) => !value)) {
      alert("Complete all fields");
      return;
    }
    updateCrm((data) => ({ ...data, [tab]: [...data[tab], record] }) as CrmData);
    form.reset();
    onSaved(tab);
  }

  const form = (tab: Tab, noun: string, fields: ReactNode) => (
    <form onSubmit={(event) => submit(event, tab)}>
      <h3>New {noun}</h3>
      {fields}
      <button type="submit">Save {noun}</button>
    </form>
  );

  const accountPicker = (
    <select name="account" aria-label="Account" required defaultValue="">
      <option value="">Select account</option>
      {accounts.map((account) => (
        <option key={account.id} value={account.id}>
          {account.name}
        </option>
      ))}
    </select>
  );

  return (
    <div className="forms">
      {form("accounts", "account", <>
        <Field name="name" label="Company name" />
        <Field name="region" label="Market / region" />
      </>)}
      {form("contacts", "contact", <>
        {accountPicker}
        <Field name="name" label="Contact name" />
        <Field name="email" label="Email" type="email" />
      </>)}
      {form("activities", "activity", <>
        {accountPicker}
        <Choices name="type" label="Activity type" values={ACTIVITY_TYPES} />
        <Field name="note" label="Activity notes" />
      </>)}
      {form("tasks", "task", <>
        {accountPicker}
        <Field name="title" label="Follow-up action" />
        <Field name="due" label="Due date" type="date" />
        <Choices name="status" label="Status" className="toned" values={STATUSES} defaultValue="Open" />
        <Choices name="priority" label="Priority" className="toned" values={PRIORITIES} defaultValue="Medium" />
      </>)}
    </div>
  );
}

function Field({ name, label, type = "text" }: { name: string; label: string; type?: string }) {
  return <input name={name} type={type} placeholder={label} aria-label={label} required />;
}

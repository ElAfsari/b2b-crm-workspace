"use client";

import { useEffect, useRef, type FormEvent } from "react";
import { AccountSelect, Field, Options } from "./ui";
import { addDays, localToday } from "@/lib/crm/logic";
import { saveCrm, useCrmState } from "@/lib/crm/store";
import { MANUAL_ACTIVITY_TYPES, PRIORITIES, STATUSES, type CrmData, type Tab } from "@/lib/crm/types";

type Values = Record<string, string>;

export const NOUNS: Record<Tab, string> = {
  accounts: "account",
  contacts: "contact",
  activities: "activity",
  tasks: "task",
};

type Props = {
  data: CrmData;
  tab: Tab;
  /** The record to edit; leave out to add one. */
  record?: CrmData[Tab][number];
  onClose: () => void;
};

export function RecordDialog({ data, tab, record, onClose }: Props) {
  const { saving } = useCrmState();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const saved = record
      ? await saveCrm("PATCH", `${tab}/${record.id}`, values, "Record updated")
      : await saveCrm("POST", tab, values, "Record added");
    if (saved) onClose();
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="dialog-title">
      <div className="panel-head">
        <h2 id="dialog-title">
          {record ? "Edit" : "New"} {NOUNS[tab]}
        </h2>
        <button type="button" className="btn outline sm" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="panel-body">
        <form className="form-grid" onSubmit={submit}>
          <Fields data={data} tab={tab} values={(record ?? {}) as Partial<Values>} />
          <button type="submit" className="btn" disabled={saving}>
            Save record
          </button>
        </form>
      </div>
    </dialog>
  );
}

function Fields({ data, tab, values }: { data: CrmData; tab: Tab; values: Partial<Values> }) {
  if (tab === "accounts") {
    return (
      <>
        <Field label="Company name">
          <input name="name" required maxLength={120} defaultValue={values.name} />
        </Field>
        <Field label="Market / region">
          <input name="region" required maxLength={80} defaultValue={values.region} />
        </Field>
      </>
    );
  }

  const account = (
    <Field label="Account">
      <AccountSelect accounts={data.accounts} defaultValue={values.account} />
    </Field>
  );

  if (tab === "contacts") {
    return (
      <>
        {account}
        <Field label="Contact name">
          <input name="name" required maxLength={120} defaultValue={values.name} />
        </Field>
        <Field label="Email">
          <input name="email" type="email" required maxLength={160} defaultValue={values.email} />
        </Field>
      </>
    );
  }

  if (tab === "activities") {
    // An activity logged by a workflow keeps its own type as an option.
    const types = [...new Set([...MANUAL_ACTIVITY_TYPES, ...(values.type ? [values.type] : [])])];
    return (
      <>
        {account}
        <Field label="Type">
          <select name="type" defaultValue={values.type}>
            <Options values={types} />
          </select>
        </Field>
        <Field label="Activity notes">
          <textarea name="note" required maxLength={1200} defaultValue={values.note} />
        </Field>
      </>
    );
  }

  return (
    <>
      {account}
      <Field label="Task title">
        <input name="title" required maxLength={180} defaultValue={values.title} />
      </Field>
      <Field label="Due date">
        <input name="due" type="date" required defaultValue={values.due ?? addDays(localToday(), 1)} />
      </Field>
      <Field label="Status">
        <select name="status" defaultValue={values.status ?? "Open"}>
          <Options values={STATUSES} />
        </select>
      </Field>
      <Field label="Priority">
        <select name="priority" defaultValue={values.priority ?? "Medium"}>
          <Options values={PRIORITIES} />
        </select>
      </Field>
    </>
  );
}

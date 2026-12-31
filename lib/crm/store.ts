"use client";

import { useSyncExternalStore } from "react";
import { notify } from "@/lib/toast";
import type { CsvRow } from "./csv";
import type { Answer, CrmData, Tab } from "./types";

// The browser's copy of the CRM. Changes go to the API, then the copy is
// loaded again, so the screen always shows what the database holds.

type State = { data: CrmData | null; error: string | null; saving: boolean };

const INITIAL: State = { data: null, error: null, saving: false };
let state = INITIAL;
let pending = 0;
let lastLoad = 0;
const listeners = new Set<() => void>();

function set(change: Partial<State>) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}

async function request<T>(method: string, path: string, body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error("Could not reach the server");
  }
  if (response.status === 401) {
    // The session ended, or the user signed out in another tab.
    window.location.assign("/login");
    throw new Error("Sign in to continue");
  }
  const result = response.status === 204 ? undefined : await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error ?? "Something went wrong");
  return result;
}

export async function loadCrm(): Promise<void> {
  const load = ++lastLoad;
  try {
    const data = await request<CrmData>("GET", "workspace");
    // A slower, older response must not replace a newer one.
    if (load === lastLoad) set({ data, error: null });
  } catch (error) {
    if (load === lastLoad) set({ error: (error as Error).message });
  }
}

/** Sends a change to the API and tells the user the outcome. Returns whether it was saved. */
export async function saveCrm<T>(
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body: object | undefined,
  notice: string | ((result: T) => string),
): Promise<boolean> {
  pending++;
  set({ saving: true });
  try {
    const result = await request<T>(method, path, body);
    await loadCrm();
    notify(typeof notice === "string" ? notice : notice(result));
    return true;
  } catch (error) {
    notify((error as Error).message, true);
    return false;
  } finally {
    pending--;
    set({ saving: pending > 0 });
  }
}

/** Imports the rows of a CSV file. Returns what is wrong with them, or null once they are saved. */
export async function importCrm(tab: Tab, rows: CsvRow[]): Promise<string | null> {
  pending++;
  set({ saving: true });
  try {
    const { added, skipped } = await request<{ added: number; skipped: number }>("POST", `import/${tab}`, { rows });
    await loadCrm();
    notify(`${added} added${skipped ? `, ${skipped} skipped because you already have them` : ""}`);
    return null;
  } catch (error) {
    return (error as Error).message;
  } finally {
    pending--;
    set({ saving: pending > 0 });
  }
}

/** Asks the assistant. Nothing is saved. Returns null, after telling the user, if it failed. */
export async function askAssistant<T>(tool: "summary" | "email" | "tasks", body: object): Promise<Answer<T> | null> {
  try {
    return await request<Answer<T>>("POST", `assistant/${tool}`, body);
  } catch (error) {
    notify((error as Error).message, true);
    return null;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (lastLoad === 0) void loadCrm();
  return () => {
    listeners.delete(listener);
  };
}

export const useCrmState = () => useSyncExternalStore(subscribe, () => state, () => INITIAL);

/** The CRM data. Use only below the Shell, which waits until it has loaded. */
export function useCrm(): CrmData {
  const { data } = useCrmState();
  if (!data) throw new Error("useCrm was used before the CRM data had loaded");
  return data;
}

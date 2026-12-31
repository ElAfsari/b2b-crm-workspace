"use client";

import { useSyncExternalStore } from "react";
import { notify } from "@/lib/toast";
import { CrmError } from "./actions";
import { parseStored } from "./logic";
import { createSeed } from "./seed";
import type { CrmData } from "./types";

// Browser-only persistence. The database and API replace this module; the
// components only depend on `useCrm`, `useCrmReady` and `updateCrm`.
const STORAGE_KEY = "crm-poc-v2";

let current: CrmData | null = null;
const listeners = new Set<() => void>();

function getSnapshot(): CrmData {
  if (!current) {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch {
      // Storage can be blocked; the demo still works in memory.
    }
    current = parseStored(raw) ?? createSeed();
  }
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Applies a change and tells the user the outcome. Returns whether it was saved. */
export function updateCrm(change: (data: CrmData) => CrmData, notice: string): boolean {
  try {
    current = change(getSnapshot());
  } catch (error) {
    if (!(error instanceof CrmError)) throw error;
    notify(error.message, true);
    return false;
  }
  listeners.forEach((listener) => listener());
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    notify(notice);
  } catch {
    notify("This browser could not store the change; it will be lost on reload", true);
  }
  return true;
}

const useSnapshot = () => useSyncExternalStore<CrmData | null>(subscribe, getSnapshot, () => null);

/** False on the server and while hydrating, when the stored data is not known yet. */
export const useCrmReady = () => useSnapshot() !== null;

/** The CRM data. Use only below the Shell, which waits until it is ready. */
export function useCrm(): CrmData {
  const data = useSnapshot();
  if (!data) throw new Error("useCrm was used before the CRM data was ready");
  return data;
}

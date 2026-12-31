"use client";

import { useSyncExternalStore } from "react";
import { parseStored } from "./logic";
import { seed } from "./seed";
import type { CrmData } from "./types";

// Browser-only persistence. The database and API replace this module; the
// components only depend on `useCrmData`, `updateCrm` and `resetCrm`.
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
    current = parseStored(raw) ?? seed;
  }
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function updateCrm(change: (data: CrmData) => CrmData) {
  current = change(getSnapshot());
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // See getSnapshot.
  }
  listeners.forEach((listener) => listener());
}

export const resetCrm = () => updateCrm(() => seed);

export const useCrmData = () => useSyncExternalStore(subscribe, getSnapshot, () => seed);

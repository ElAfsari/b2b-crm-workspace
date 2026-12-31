"use client";

import { useSyncExternalStore } from "react";

export type Toast = { text: string; error: boolean } | null;

let toast: Toast = null;
let timer: ReturnType<typeof setTimeout>;
const listeners = new Set<() => void>();

function set(next: Toast) {
  toast = next;
  listeners.forEach((listener) => listener());
}

export function notify(text: string, error = false) {
  set({ text, error });
  clearTimeout(timer);
  timer = setTimeout(() => set(null), 4200);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useToast = () => useSyncExternalStore(subscribe, () => toast, () => null);

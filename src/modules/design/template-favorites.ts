import { useSyncExternalStore } from "react";

const key = "dcb-template-favorites-v1";
const empty: readonly string[] = [];
let raw: string | null | undefined;
let favorites = empty;

function read() {
  try {
    const next = localStorage.getItem(key);
    if (next !== raw) {
      raw = next;
      const parsed: unknown = JSON.parse(next ?? "[]");
      favorites = Array.isArray(parsed) ? [...new Set(parsed.filter((id): id is string => typeof id === "string"))].slice(0, 200) : empty;
    }
  } catch {
    // Keep the last available choices when this browser blocks storage.
  }
  return favorites;
}

function subscribe(listener: () => void) {
  const storage = (event: StorageEvent) => { if (event.key === key || event.key === null) listener(); };
  window.addEventListener("storage", storage);
  window.addEventListener(key, listener);
  return () => { window.removeEventListener("storage", storage); window.removeEventListener(key, listener); };
}

export function useTemplateFavorites() {
  return useSyncExternalStore(subscribe, read, () => empty);
}

export function toggleTemplateFavorite(id: string) {
  const previous = read();
  const existing = previous.includes(id);
  const next = existing ? previous.filter(value => value !== id) : [id, ...previous].slice(0, 200);
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    return undefined;
  }
  window.dispatchEvent(new Event(key));
  return !existing;
}

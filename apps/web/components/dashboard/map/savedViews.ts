import { useCallback, useSyncExternalStore } from "react";

import type { MapFilter } from "./group";
import { NO_FILTER } from "./group";

export interface SavedView {
  name: string;
  filter: MapFilter;
}

const KEY = "karte-views";
const EVENT = "karte-views-changed";
const EMPTY: SavedView[] = [];

/** Reads the stored views; anything unreadable counts as no views. */
export function parseViews(raw: string | null): SavedView[] {
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.flatMap((v) =>
      v && typeof v.name === "string" && v.name
        ? [{ name: v.name, filter: { ...NO_FILTER, ...v.filter } }]
        : [],
    );
  } catch {
    return [];
  }
}

/** Replaces the view of the same name, or adds it. */
export function withView(views: SavedView[], view: SavedView): SavedView[] {
  return [...views.filter((v) => v.name !== view.name), view].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}

let cache: { raw: string | null; views: SavedView[] } = {
  raw: null,
  views: EMPTY,
};
function snapshot(): SavedView[] {
  const raw = window.localStorage.getItem(KEY);
  if (raw !== cache.raw) {
    cache = { raw, views: parseViews(raw) };
  }
  return cache.views;
}
function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

/** Views kept in this browser only. */
export function useSavedViews() {
  const views = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  const write = useCallback((next: SavedView[]) => {
    window.localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return {
    views,
    save: (view: SavedView) => write(withView(snapshot(), view)),
    remove: (name: string) => write(snapshot().filter((v) => v.name !== name)),
  };
}

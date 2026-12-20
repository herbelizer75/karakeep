import type { Readable } from "node:stream";

import { fetchWithProxy, validateUrl } from "../network";

import { db } from "@karakeep/db";
import logger from "@karakeep/shared/logger";
import type { PlacedBookmark } from "@karakeep/trpc/lib/map/bookmarks";
import {
  listPlacedBookmarks,
  placeQueries,
} from "@karakeep/trpc/lib/map/bookmarks";
import type { LatLng } from "@karakeep/trpc/lib/map/extract";
import { extractCoordinates } from "@karakeep/trpc/lib/map/extract";
import {
  createGeocoder,
  GeocoderUnavailable,
} from "@karakeep/trpc/lib/map/geocode";
import type { MapStore } from "@karakeep/trpc/lib/map/store";
import { mapStorePath, openMapStore } from "@karakeep/trpc/lib/map/store";

const FIRST_RUN_MS = 60_000;
const INTERVAL_MS = 15 * 60_000;
const MAX_PAGE_BYTES = 2 * 1024 * 1024;

/**
 * HTML of a public page. Returns null for pages that will never work (internal
 * address, client error, not HTML) and throws for failures worth retrying.
 */
export async function fetchHtml(url: string): Promise<string | null> {
  if (!(await validateUrl(url, false)).ok) {
    return null;
  }
  const response = await fetchWithProxy(url, {
    signal: AbortSignal.timeout(10_000),
  });
  const discard = () => (response.body as Readable | null)?.destroy();
  if (response.status === 429 || response.status >= 500) {
    discard();
    throw new Error(`HTTP ${response.status}`);
  }
  if (
    !response.ok ||
    !response.headers.get("content-type")?.includes("text/html")
  ) {
    discard();
    return null;
  }

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    chunks.push(Buffer.from(chunk));
    size += chunk.length;
    if (size >= MAX_PAGE_BYTES) {
      break;
    }
  }
  return Buffer.concat(chunks).subarray(0, MAX_PAGE_BYTES).toString("utf8");
}

export async function syncMap(deps: {
  bookmarks: PlacedBookmark[];
  store: MapStore;
  geocode: (query: string) => Promise<LatLng | null>;
  fetchHtml: (url: string) => Promise<string | null>;
}): Promise<void> {
  const { store } = deps;
  let geocoderDown = false;

  for (const bookmark of deps.bookmarks) {
    const { id, url } = bookmark;
    if (url && store.getPage(id)?.url !== url) {
      try {
        const html = await deps.fetchHtml(url);
        store.putPage(id, url, html ? extractCoordinates(html) : null);
      } catch (error) {
        logger.debug(`[map] Could not load page of bookmark ${id}: ${error}`);
      }
    }
    const page = store.getPage(id);
    if (geocoderDown || (page && page.url === url && page.point)) {
      continue;
    }

    try {
      for (const chain of placeQueries(bookmark.tags.map((t) => t.name))) {
        for (const query of chain) {
          if (await deps.geocode(query)) {
            break;
          }
        }
      }
    } catch (error) {
      if (!(error instanceof GeocoderUnavailable)) {
        throw error;
      }
      logger.warn(`[map] ${error.message}; trying again in the next run`);
      geocoderDown = true;
    }
  }
}

/** Runs a sync shortly after start and then every 15 minutes, never overlapping. */
export function startMapWorker(): () => void {
  let store: MapStore;
  try {
    store = openMapStore(mapStorePath());
  } catch (error) {
    // Only the map stays empty; all other workers have to keep running.
    logger.error(`[map] Cannot open the map store, sync disabled: ${error}`);
    return () => undefined;
  }
  const geocode = createGeocoder(store, {
    fetch,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: Date.now,
  });
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;

  const run = async () => {
    try {
      await syncMap({
        bookmarks: await listPlacedBookmarks(db),
        store,
        geocode,
        fetchHtml,
      });
    } catch (error) {
      logger.error(`[map] Sync failed: ${error}`);
    }
    if (!stopped) {
      timer = setTimeout(run, INTERVAL_MS);
    }
  };
  timer = setTimeout(run, FIRST_RUN_MS);

  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

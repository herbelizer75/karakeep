import type { LatLng } from "./extract";
import type { MapStore } from "./store";

const SEARCH_URL =
  "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=";
const MIN_INTERVAL_MS = 1100;
const RETRY_MISS_MS = 30 * 24 * 60 * 60 * 1000;

export class GeocoderUnavailable extends Error {}

export function createGeocoder(
  store: MapStore,
  deps: {
    fetch: typeof fetch;
    sleep: (ms: number) => Promise<void>;
    now: () => number;
  },
): (query: string) => Promise<LatLng | null> {
  let lastRequest = 0;

  return async (query) => {
    const cached = store.getPlace(query);
    if (
      cached &&
      (cached.point || deps.now() - cached.checkedAt < RETRY_MISS_MS)
    ) {
      return cached.point;
    }

    const wait = lastRequest + MIN_INTERVAL_MS - deps.now();
    if (wait > 0) {
      await deps.sleep(wait);
    }
    lastRequest = deps.now();

    let results: { lat: string; lon: string }[];
    try {
      const response = await deps.fetch(
        SEARCH_URL + encodeURIComponent(query),
        {
          headers: { "User-Agent": "karakeep-karte/1.0" },
          signal: AbortSignal.timeout(10_000),
        },
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      results = (await response.json()) as { lat: string; lon: string }[];
    } catch (error) {
      throw new GeocoderUnavailable(`Nominatim: ${String(error)}`);
    }

    const point = results[0]
      ? { lat: Number(results[0].lat), lng: Number(results[0].lon) }
      : null;
    store.putPlace(query, point);
    return point;
  };
}

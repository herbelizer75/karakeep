import { toLatLng } from "./extract";
import { GeocoderUnavailable } from "./geocode";

const SEARCH_URL =
  "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=";
const MIN_INTERVAL_MS = 1100;

export interface PlaceHit {
  name: string;
  lat: number;
  lng: number;
}

/** Free-text place search for the position editor (several hits, not cached). */
export function createPlaceSearch(deps: {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}): (query: string) => Promise<PlaceHit[]> {
  let lastRequest = 0;

  return async (query) => {
    const wait = lastRequest + MIN_INTERVAL_MS - deps.now();
    if (wait > 0) {
      await deps.sleep(wait);
    }
    lastRequest = deps.now();

    let results: { lat: string; lon: string; display_name?: string }[];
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
      results = (await response.json()) as typeof results;
      if (!Array.isArray(results)) {
        throw new Error("unexpected response");
      }
    } catch (error) {
      throw new GeocoderUnavailable(`Nominatim: ${String(error)}`);
    }

    return results.flatMap((r) => {
      const point = toLatLng(r.lat, r.lon);
      return point
        ? [{ name: r.display_name ?? query, lat: point.lat, lng: point.lng }]
        : [];
    });
  };
}

import type { LatLng } from "./extract";
import type { MapStore } from "./store";
import { toLatLng } from "./extract";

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

  const search = async (query: string, extra = ""): Promise<LatLng | null> => {
    const wait = lastRequest + MIN_INTERVAL_MS - deps.now();
    if (wait > 0) {
      await deps.sleep(wait);
    }
    lastRequest = deps.now();

    let results: { lat: string; lon: string }[];
    try {
      const response = await deps.fetch(
        SEARCH_URL + encodeURIComponent(query) + extra,
        {
          headers: { "User-Agent": "karakeep-karte/1.0" },
          signal: AbortSignal.timeout(10_000),
        },
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      results = (await response.json()) as { lat: string; lon: string }[];
      if (!Array.isArray(results)) {
        throw new Error("unexpected response");
      }
    } catch (error) {
      throw new GeocoderUnavailable(`Nominatim: ${String(error)}`);
    }

    return results[0] ? toLatLng(results[0].lat, results[0].lon) : null;
  };

  /**
   * "Place @ Region" looks for the place around the region only: region names
   * such as "Eifel" are no administrative areas Nominatim could filter by.
   */
  const lookup = async (query: string): Promise<LatLng | null> => {
    const cached = store.getPlace(query);
    if (
      cached &&
      (cached.point || deps.now() - cached.checkedAt < RETRY_MISS_MS)
    ) {
      return cached.point;
    }

    const [place, region] = query.split(" @ ");
    let point: LatLng | null = null;
    if (!region) {
      point = await search(query);
    } else {
      const center = await lookup(region);
      if (center) {
        const box = [
          center.lng - 1.5,
          center.lat + 1,
          center.lng + 1.5,
          center.lat - 1,
        ].map((n) => Number(n.toFixed(4)));
        point = await search(place, `&viewbox=${box.join(",")}&bounded=1`);
      }
    }

    store.putPlace(query, point);
    return point;
  };

  return lookup;
}

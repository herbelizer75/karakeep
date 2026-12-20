import { describe, expect, test, vi } from "vitest";

import { createPlaceSearch } from "./search";
import { GeocoderUnavailable } from "./geocode";

function setup(body: unknown, ok = true) {
  const fetch = vi.fn(async (_url: string, _init?: unknown) => ({
    ok,
    status: ok ? 200 : 503,
    json: async () => body,
  }));
  const sleep = vi.fn(async (_ms: number) => undefined);
  let time = 1_000_000;
  const search = createPlaceSearch({
    fetch: fetch as unknown as typeof globalThis.fetch,
    sleep,
    now: () => time,
  });
  return { fetch, sleep, search, advance: (ms: number) => (time += ms) };
}

describe("place search", () => {
  test("returns named results with coordinates", async () => {
    const { search, fetch } = setup([
      { lat: "50.3", lon: "7.1", display_name: "Monreal, Eifel, Germany" },
      { lat: "bad", lon: "7", display_name: "Broken" },
    ]);
    expect(await search("Monreal")).toEqual([
      { name: "Monreal, Eifel, Germany", lat: 50.3, lng: 7.1 },
    ]);
    const url = String(fetch.mock.calls[0]![0]);
    expect(url).toContain("limit=5");
    expect(url).toContain("q=Monreal");
  });

  test("throttles to one request per second", async () => {
    const { search, sleep } = setup([]);
    await search("a");
    await search("b");
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  test("reports an unreachable service", async () => {
    const { search } = setup([], false);
    await expect(search("x")).rejects.toThrow(GeocoderUnavailable);
  });
});

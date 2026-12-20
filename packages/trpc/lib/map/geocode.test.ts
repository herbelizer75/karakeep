import { beforeEach, describe, expect, test, vi } from "vitest";

import { createGeocoder, GeocoderUnavailable } from "./geocode";
import { openMapStore } from "./store";

const DAY = 24 * 60 * 60 * 1000;
const hit = () => new Response(JSON.stringify([{ lat: "50.3", lon: "7.1" }]));
const miss = () => new Response("[]");

describe("geocoder", () => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  const sleep = vi.fn((_ms: number) => Promise.resolve());
  let time: number;
  let store: ReturnType<typeof openMapStore>;
  let geocode: ReturnType<typeof createGeocoder>;

  beforeEach(() => {
    fetch.mockReset();
    sleep.mockClear();
    time = Date.now();
    store = openMapStore(":memory:");
    geocode = createGeocoder(store, { fetch, sleep, now: () => time });
  });

  test("caches hits", async () => {
    fetch.mockImplementation(async () => hit());
    expect(await geocode("Monreal, Eifel")).toEqual({ lat: 50.3, lng: 7.1 });
    await geocode("Monreal, Eifel");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0][0])).toContain("q=Monreal%2C%20Eifel");
    expect(fetch.mock.calls[0][1]?.headers).toEqual({
      "User-Agent": "karakeep-karte/1.0",
    });
  });

  test("remembers misses for 30 days", async () => {
    fetch.mockImplementation(async () => miss());
    expect(await geocode("Nirgendwo")).toBeNull();
    await geocode("Nirgendwo");
    expect(fetch).toHaveBeenCalledTimes(1);
    time += 31 * DAY;
    await geocode("Nirgendwo");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test.each([
    ["429", async () => new Response("", { status: 429 })],
    ["network error", async () => Promise.reject(new Error("offline"))],
    ["garbage", async () => new Response("<html>")],
    ["error object", async () => new Response('{"error":"x"}')],
  ])("stores nothing on %s", async (_name, response) => {
    fetch.mockImplementation(response);
    await expect(geocode("x")).rejects.toThrow(GeocoderUnavailable);
    expect(store.getPlace("x")).toBeUndefined();
  });

  test("searches around the region for 'place @ region'", async () => {
    fetch.mockImplementation(async () => hit());
    await geocode("Monreal @ Eifel");
    const urls = fetch.mock.calls.map((c) => String(c[0]));
    expect(urls[0]).toContain("q=Eifel");
    expect(urls[1]).toContain("q=Monreal");
    expect(urls[1]).toContain("viewbox=5.6,51.3,8.6,49.3&bounded=1");
    expect(store.getPlace("Monreal @ Eifel")?.point).not.toBeNull();
  });

  test("finds nothing around an unknown region", async () => {
    fetch.mockImplementation(async () => miss());
    expect(await geocode("Monreal @ Nirgendwo")).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test("keeps 1100 ms between requests", async () => {
    fetch.mockImplementation(async () => hit());
    await geocode("a");
    time += 100;
    await geocode("b");
    expect(sleep).toHaveBeenCalledWith(1000);
  });
});

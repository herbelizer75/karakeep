import { beforeEach, describe, expect, test, vi } from "vitest";

import type { PlacedBookmark } from "@karakeep/trpc/lib/map/bookmarks";
import { placeQueries } from "@karakeep/trpc/lib/map/bookmarks";
import { GeocoderUnavailable } from "@karakeep/trpc/lib/map/geocode";
import { openMapStore } from "@karakeep/trpc/lib/map/store";

vi.mock("@karakeep/trpc/lib/map/store", async (original) => ({
  ...(await original<typeof import("@karakeep/trpc/lib/map/store")>()),
  mapStorePath: () => "/does/not/exist/karte.db",
}));

import { fetchHtml, startMapWorker, syncMap } from "./mapWorker";

const bookmark = (
  id: string,
  url: string | null,
  ...tags: string[]
): PlacedBookmark => ({
  userId: "u",
  id,
  title: id,
  url,
  tags: tags.map((name) => ({ id: name, name })),
  favourited: false,
  savedAt: 0,
  lists: [],
});

const geoPage =
  '<script type="application/ld+json">{"geo":{"latitude":50,"longitude":7}}</script>';

describe("placeQueries", () => {
  test("tries the region hint first", () => {
    expect(placeQueries(["Ort: Monreal", "Region: Eifel"])).toEqual([
      ["Monreal @ Eifel", "Monreal"],
    ]);
  });

  test("falls back to the region", () => {
    expect(placeQueries(["Region: Eifel"])).toEqual([["Eifel"]]);
  });
});

describe("syncMap", () => {
  let store: ReturnType<typeof openMapStore>;
  const geocode = vi.fn<(q: string) => Promise<null | object>>();
  const fetchPage = vi.fn<(url: string) => Promise<string | null>>();
  const run = (bookmarks: PlacedBookmark[]) =>
    syncMap({
      bookmarks,
      store,
      geocode: geocode as never,
      fetchHtml: fetchPage,
    });

  beforeEach(() => {
    store = openMapStore(":memory:");
    geocode.mockReset().mockResolvedValue({ lat: 1, lng: 2 });
    fetchPage.mockReset().mockResolvedValue("<html></html>");
  });

  test("loads each page once until its URL changes", async () => {
    fetchPage.mockResolvedValue(geoPage);
    await run([bookmark("a", "https://a.example", "Ort: X")]);
    await run([bookmark("a", "https://a.example", "Ort: X")]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(geocode).not.toHaveBeenCalled();
    await run([bookmark("a", "https://b.example", "Ort: X")]);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  test("continues after a failed page load and retries it later", async () => {
    fetchPage.mockRejectedValueOnce(new Error("timeout"));
    await run([
      bookmark("a", "https://a.example", "Ort: X"),
      bookmark("b", null, "Ort: Y"),
    ]);
    expect(geocode.mock.calls).toEqual([["X"], ["Y"]]);
    expect(store.getPage("a")).toBeUndefined();
  });

  test("asks without the region only after a miss", async () => {
    await run([bookmark("a", null, "Ort: X", "Region: R")]);
    expect(geocode.mock.calls).toEqual([["X @ R"]]);
    geocode.mockClear().mockResolvedValueOnce(null);
    await run([bookmark("a", null, "Ort: X", "Region: R")]);
    expect(geocode.mock.calls).toEqual([["X @ R"], ["X"]]);
  });

  test("ends quietly when the geocoder is unavailable", async () => {
    geocode.mockRejectedValue(new GeocoderUnavailable("429"));
    await expect(
      run([bookmark("a", null, "Ort: X"), bookmark("b", null, "Ort: Y")]),
    ).resolves.toBeUndefined();
    expect(geocode).toHaveBeenCalledTimes(1);
  });
});

describe("fetchHtml", () => {
  test("refuses internal addresses", async () => {
    expect(await fetchHtml("http://127.0.0.1/")).toBeNull();
  });
});

describe("startMapWorker", () => {
  test("does not take down the other workers without its file", () => {
    expect(() => startMapWorker()()).not.toThrow();
  });
});

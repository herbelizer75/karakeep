import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";

import { BookmarkTypes } from "@karakeep/shared/types/bookmarks";

import type { APICallerType, CustomTestContext } from "../testUtils";
import { openMapStore } from "../lib/map/store";
import { defaultBeforeEach, getApiCaller } from "../testUtils";

const file = vi.hoisted(() => ({ path: "" }));
vi.mock("../lib/map/store", async (original) => ({
  ...(await original<typeof import("../lib/map/store")>()),
  mapStorePath: () => file.path,
}));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "karte-router-"));
file.path = path.join(dir, "karte.db");
const store = openMapStore(file.path);
afterAll(() => store.close());

beforeEach<CustomTestContext>(defaultBeforeEach(true));

const URL_A = "https://a.example/";

async function add(api: APICallerType, url: string, ...tags: string[]) {
  const { id } = await api.bookmarks.createBookmark({
    type: BookmarkTypes.LINK,
    url,
  });
  await api.bookmarks.updateTags({
    bookmarkId: id,
    attach: tags.map((tagName) => ({ tagName })),
    detach: [],
  });
  return id;
}

describe("map routes", () => {
  store.putPlace("Monreal @ Eifel", { lat: 50.3, lng: 7.15 });
  store.putPlace("Eich", { lat: 49.75, lng: 8.4 });
  store.putPlace("Eifel", { lat: 50.2, lng: 6.8 });

  test<CustomTestContext>("prefers override over page over place", async ({
    apiCallers,
  }) => {
    const api = apiCallers[0];
    const id = await add(api, URL_A, "Ort: Monreal", "Region: Eifel");
    const get = async () => (await api.map.get()).points[0];

    expect(await get()).toMatchObject({
      bookmarkId: id,
      source: "place",
      lat: 50.3,
      title: URL_A,
      url: URL_A,
    });
    expect((await get()).tags.map((t) => t.name).sort()).toEqual([
      "Ort: Monreal",
      "Region: Eifel",
    ]);

    store.putPage(id, URL_A, { lat: 1, lng: 2 });
    expect(await get()).toMatchObject({ source: "page", lat: 1, lng: 2 });

    await api.map.setOverride({
      bookmarkId: id,
      point: { lat: 3, lng: 4 },
      hidden: false,
    });
    expect(await get()).toMatchObject({ source: "override", lat: 3, lng: 4 });
  });

  test<CustomTestContext>("marks region-only bookmarks", async ({
    apiCallers,
  }) => {
    await add(apiCallers[0], URL_A, "Region: Eifel");
    const { points } = await apiCallers[0].map.get();
    expect(points[0].source).toBe("region");
  });

  test<CustomTestContext>("returns one point per place and lists unresolved ones", async ({
    apiCallers,
  }) => {
    const api = apiCallers[0];
    await add(api, URL_A, "Ort: Monreal", "Ort: Eich", "Region: Eifel");
    await add(api, "https://b.example/", "Ort: Nirgendwo");
    store.putPlace("Eich @ Eifel", null);
    const { points, unplaced } = await api.map.get();
    expect(points).toHaveLength(2);
    expect(unplaced.map((u) => u.title)).toEqual(["https://b.example/"]);
  });

  test<CustomTestContext>("hides, lists and restores a point", async ({
    apiCallers,
  }) => {
    const api = apiCallers[0];
    const id = await add(api, URL_A, "Ort: Eich");
    await api.map.setOverride({ bookmarkId: id, point: null, hidden: true });
    let result = await api.map.get();
    expect(result.points).toHaveLength(0);
    expect(result.hidden.map((h) => h.bookmarkId)).toEqual([id]);
    await api.map.setOverride({
      bookmarkId: id,
      point: null,
      hidden: false,
      reset: true,
    });
    result = await api.map.get();
    expect(result.points).toHaveLength(1);
  });

  test<CustomTestContext>("drops removed tags and deleted bookmarks", async ({
    apiCallers,
  }) => {
    const api = apiCallers[0];
    const a = await add(api, URL_A, "Ort: Eich");
    const b = await add(api, "https://b.example/", "Ort: Eich");
    await api.bookmarks.updateTags({
      bookmarkId: a,
      attach: [],
      detach: [{ tagName: "Ort: Eich" }],
    });
    await api.bookmarks.deleteBookmark({ bookmarkId: b });
    expect((await api.map.get()).points).toHaveLength(0);
  });

  test<CustomTestContext>("places a bookmark without place tags by hand", async ({
    apiCallers,
  }) => {
    const api = apiCallers[0];
    const id = await add(api, URL_A, "Wanderung");
    expect((await api.map.get()).points).toHaveLength(0);

    await api.map.setOverride({
      bookmarkId: id,
      point: { lat: 3, lng: 4 },
      hidden: false,
    });
    expect((await api.map.get()).points).toMatchObject([
      { bookmarkId: id, source: "override", lat: 3, lng: 4 },
    ]);
    expect((await apiCallers[1].map.get()).points).toHaveLength(0);
  });

  test<CustomTestContext>("carries favourite, saved date and lists for filtering", async ({
    apiCallers,
  }) => {
    const api = apiCallers[0];
    const id = await add(api, URL_A, "Ort: Eich");
    await add(api, "https://b.example/", "Ort: Eich");
    const list = await api.lists.create({
      name: "Eifel",
      icon: "🏔️",
      type: "manual",
    });
    await api.lists.addToList({ listId: list.id, bookmarkId: id });
    await api.bookmarks.updateBookmark({ bookmarkId: id, favourited: true });

    const { points, lists } = await api.map.get();
    const mine = points.find((p) => p.bookmarkId === id)!;
    const other = points.find((p) => p.bookmarkId !== id)!;
    expect(mine).toMatchObject({ favourited: true, listIds: [list.id] });
    expect(mine.savedAt).toBeGreaterThan(0);
    expect(other).toMatchObject({ favourited: false, listIds: [] });
    expect(lists).toEqual([{ id: list.id, name: "Eifel" }]);
  });

  test<CustomTestContext>("keeps users apart", async ({ apiCallers }) => {
    const id = await add(apiCallers[0], URL_A, "Ort: Eich");
    expect((await apiCallers[1].map.get()).points).toHaveLength(0);
    await expect(
      apiCallers[1].map.setOverride({
        bookmarkId: id,
        point: null,
        hidden: true,
      }),
    ).rejects.toThrow(/not found/i);
    expect((await apiCallers[0].map.get()).points).toHaveLength(1);
  });

  test<CustomTestContext>("searches places and rejects short queries", async ({
    apiCallers,
  }) => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => [{ lat: "50.3", lon: "7.1", display_name: "Monreal" }],
    } as Response);
    try {
      expect(
        await apiCallers[0].map.searchPlaces({ query: "Monreal" }),
      ).toEqual([{ name: "Monreal", lat: 50.3, lng: 7.1 }]);
      await expect(
        apiCallers[0].map.searchPlaces({ query: " a " }),
      ).rejects.toThrow();
    } finally {
      spy.mockRestore();
    }
  });

  test<CustomTestContext>("rejects API keys", async ({ db }) => {
    const api = getApiCaller(db, "u", undefined, "user", {
      type: "apiKey",
      keyId: "k",
      scopes: ["full"] as never,
    });
    await expect(api.map.get()).rejects.toThrow(/API key/i);
  });
});

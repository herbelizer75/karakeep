import { describe, expect, test } from "vitest";

import type { MapPoint } from "@karakeep/trpc/routers/map";

import { filterPoints, groupPoints, pointsInView } from "./group";

const point = (id: string, lat: number, ...tags: string[]): MapPoint => ({
  bookmarkId: id,
  title: id,
  url: null,
  lat,
  lng: 7,
  source: "place",
  tags: tags.map((name) => ({ id: name, name })),
  favourited: false,
  savedAt: 0,
  listIds: [],
});

describe("groupPoints", () => {
  test("groups coordinates equal to four decimals", () => {
    const groups = groupPoints(
      [point("a", 50.00001), point("b", 50.00002), point("c", 50.1)],
      null,
    );
    expect(groups.map((g) => g.points.map((p) => p.bookmarkId))).toEqual([
      ["a", "b"],
      ["c"],
    ]);
  });

  test("filters by tag", () => {
    const groups = groupPoints(
      [point("a", 50, "Wanderung"), point("b", 50)],
      "Wanderung",
    );
    expect(groups[0].points).toHaveLength(1);
  });

  test("handles an empty list", () => {
    expect(groupPoints([], null)).toEqual([]);
  });
});

describe("pointsInView", () => {
  const view = { south: 49, west: 6, north: 51, east: 8 };
  const ids = (
    points: MapPoint[],
    bounds: Parameters<typeof pointsInView>[1],
  ) => pointsInView(groupPoints(points, null), bounds).map((p) => p.bookmarkId);

  test("keeps only points inside the view", () => {
    const outside = { ...point("east", 50), lng: 9 };
    expect(ids([point("in", 50), point("north", 52), outside], view)).toEqual([
      "in",
    ]);
  });

  test("lists the points nearest to the centre first", () => {
    expect(ids([point("far", 50.9), point("near", 50.1)], view)).toEqual([
      "near",
      "far",
    ]);
  });

  test("lists a bookmark with two places once", () => {
    expect(ids([point("a", 50), point("a", 50.5)], view)).toEqual(["a"]);
  });

  test("handles a view across the date line", () => {
    const fiji = { ...point("fiji", -17), lng: -179 };
    expect(
      ids([fiji], { south: -20, west: 170, north: -10, east: 190 }),
    ).toEqual(["fiji"]);
  });
});

describe("filterPoints", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const now = 100 * DAY;
  const none = { tag: "", listId: "", favourite: false, days: 0 };
  const a = { ...point("a", 50, "Wanderung"), listIds: ["l1"], savedAt: now };
  const b = { ...point("b", 51), favourited: true, savedAt: now - 40 * DAY };

  test("keeps everything without a filter", () => {
    expect(filterPoints([a, b], none, now)).toEqual([a, b]);
  });

  test("combines the filters", () => {
    const ids = (f: Partial<typeof none>) =>
      filterPoints([a, b], { ...none, ...f }, now).map((p) => p.bookmarkId);
    expect(ids({ tag: "Wanderung" })).toEqual(["a"]);
    expect(ids({ listId: "l1" })).toEqual(["a"]);
    expect(ids({ favourite: true })).toEqual(["b"]);
    expect(ids({ days: 30 })).toEqual(["a"]);
    expect(ids({ days: 30, favourite: true })).toEqual([]);
  });
});

import { describe, expect, test } from "vitest";

import type { MapPoint } from "@karakeep/trpc/routers/map";

import { groupPoints } from "./group";

const point = (id: string, lat: number, ...tags: string[]): MapPoint => ({
  bookmarkId: id,
  title: id,
  url: null,
  lat,
  lng: 7,
  source: "place",
  tags: tags.map((name) => ({ id: name, name })),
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

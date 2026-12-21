import { describe, expect, test } from "vitest";

import { NO_FILTER } from "./group";
import { parseViews, withView } from "./savedViews";

describe("saved views", () => {
  test("reads stored views and fills in missing filter fields", () => {
    expect(
      parseViews('[{"name":"Eifel","filter":{"tag":"Region: Eifel"}}]'),
    ).toEqual([
      { name: "Eifel", filter: { ...NO_FILTER, tag: "Region: Eifel" } },
    ]);
  });

  test("ignores broken storage", () => {
    expect(parseViews("{nope")).toEqual([]);
    expect(parseViews('{"a":1}')).toEqual([]);
    expect(parseViews('[{"name":""},{"x":1}]')).toEqual([]);
    expect(parseViews(null)).toEqual([]);
  });

  test("saving under an existing name replaces it", () => {
    const old = { name: "B", filter: NO_FILTER };
    const views = withView([{ name: "A", filter: NO_FILTER }, old], {
      name: "B",
      filter: { ...NO_FILTER, favourite: true },
    });
    expect(views.map((v) => v.name)).toEqual(["A", "B"]);
    expect(views[1].filter.favourite).toBe(true);
  });
});

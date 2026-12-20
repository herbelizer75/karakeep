import { describe, expect, test } from "vitest";

import { extractCoordinates, parsePlaceTags } from "./extract";

const ld = (o: unknown) =>
  `<script type="application/ld+json">${JSON.stringify(o)}</script>`;

describe("parsePlaceTags", () => {
  test("splits place and region tags", () => {
    expect(
      parsePlaceTags(["Ort: Monreal", "Region: Eifel", "Wanderung"]),
    ).toEqual({ orte: ["Monreal"], region: "Eifel" });
  });

  test("ignores case, spacing and empty values", () => {
    expect(parsePlaceTags(["ort:  Eich ", "Ort: "])).toEqual({
      orte: ["Eich"],
      region: null,
    });
  });
});

describe("extractCoordinates", () => {
  const expected = { lat: 50.29, lng: 7.15 };

  test("reads nested JSON-LD geo", () => {
    expect(
      extractCoordinates(
        ld({ "@graph": [{ geo: { latitude: "50.29", longitude: "7.15" } }] }),
      ),
    ).toEqual(expected);
  });

  test("reads geo.position meta", () => {
    expect(
      extractCoordinates('<meta name="geo.position" content="50.29;7.15">'),
    ).toEqual(expected);
  });

  test("reads place:location meta", () => {
    expect(
      extractCoordinates(
        '<meta property="place:location:latitude" content="50.29"><meta content="7.15" property="place:location:longitude">',
      ),
    ).toEqual(expected);
  });

  test.each([
    ["zero island", ld({ geo: { latitude: 0, longitude: 0 } })],
    ["out of range", ld({ geo: { latitude: 95, longitude: 7 } })],
    ["empty strings", ld({ geo: { latitude: "", longitude: "" } })],
    ["broken JSON", '<script type="application/ld+json">{kaputt</script>'],
  ])("ignores %s", (_name, html) => {
    expect(extractCoordinates(html)).toBeNull();
  });
});

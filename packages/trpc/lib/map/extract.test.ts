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

  test("takes the start of an embedded route (lng,lat)", () => {
    expect(
      extractCoordinates('<div data-coordinates="[[7.15,50.29],[7.2,50.3]]">'),
    ).toEqual(expected);
  });

  test("reads a geocoordinates object in embedded data", () => {
    expect(
      extractCoordinates(
        '{"geocoordinates":{"longitude":7.15,"latitude":50.29},"x":1}',
      ),
    ).toEqual(expected);
  });

  test("reads a directions link", () => {
    expect(
      extractCoordinates(
        '<a href="https://maps.google.com/maps?daddr=50.29%2C7.15">',
      ),
    ).toEqual(expected);
  });

  test("ignores coordinates of advertisers", () => {
    expect(
      extractCoordinates(
        '{"businessLocationCoordinates":{"latitude":49.3,"longitude":8.1}}',
      ),
    ).toBeNull();
  });

  test.each([
    ["unclosed meta tags", "<meta ".repeat(100_000)],
    ["unclosed scripts", '<script type="application/ld+json">'.repeat(30_000)],
    ["unclosed geocoordinates", '"geocoordinates":{'.repeat(50_000)],
  ])("stays fast on %s", (_name, html) => {
    const start = Date.now();
    expect(extractCoordinates(html)).toBeNull();
    expect(Date.now() - start).toBeLessThan(2000);
  });
});

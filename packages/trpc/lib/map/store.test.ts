import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import type { MapStore } from "./store";
import { openMapStore } from "./store";

const point = { lat: 50.29, lng: 7.15 };

describe("map store", () => {
  let dir: string;
  let file: string;
  let store: MapStore;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "karte-"));
    file = path.join(dir, "karte.db");
    store = openMapStore(file);
  });

  afterEach(() => {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("distinguishes unknown from not found", () => {
    expect(store.getPlace("x")).toBeUndefined();
    store.putPlace("x", null);
    expect(store.getPlace("x")?.point).toBeNull();
    expect(store.getPlace("x")?.checkedAt).toBeGreaterThan(0);
  });

  test("replaces values", () => {
    store.putPlace("x", null);
    store.putPlace("x", point);
    expect(store.getPlace("x")?.point).toEqual(point);
    store.putPage("b1", "https://a.example", null);
    store.putPage("b1", "https://b.example", point);
    expect(store.getPage("b1")).toEqual({ url: "https://b.example", point });
  });

  test("keeps overrides per user and removes them", () => {
    store.setOverride("a", "b1", { point, hidden: false });
    expect(store.getOverride("a", "b1")).toEqual({ point, hidden: false });
    expect(store.getOverride("b", "b1")).toBeUndefined();
    store.setOverride("a", "b1", null);
    expect(store.getOverride("a", "b1")).toBeUndefined();
  });

  test("persists across reopen", () => {
    store.setOverride("a", "b1", { point: null, hidden: true });
    store.close();
    store = openMapStore(file);
    expect(store.getOverride("a", "b1")).toEqual({ point: null, hidden: true });
  });
});

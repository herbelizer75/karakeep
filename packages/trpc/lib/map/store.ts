import path from "node:path";

import { openSqliteDatabase } from "@karakeep/db/sqlite";
import serverConfig from "@karakeep/shared/config";

import type { LatLng } from "./extract";

export interface Override {
  point: LatLng | null;
  hidden: boolean;
}

export interface MapStore {
  getPlace(
    query: string,
  ): { point: LatLng | null; checkedAt: number } | undefined;
  putPlace(query: string, point: LatLng | null): void;
  getPage(
    bookmarkId: string,
  ): { url: string; point: LatLng | null } | undefined;
  putPage(bookmarkId: string, url: string, point: LatLng | null): void;
  getOverride(userId: string, bookmarkId: string): Override | undefined;
  setOverride(userId: string, bookmarkId: string, value: Override | null): void;
  /** Bookmarks the user placed or hid by hand. */
  listOverrideIds(userId: string): string[];
  close(): void;
}

export function mapStorePath(): string {
  return path.join(serverConfig.dataDir, "karte.db");
}

interface Coords {
  lat: number | null;
  lng: number | null;
}

const toPoint = ({ lat, lng }: Coords): LatLng | null =>
  lat === null || lng === null ? null : { lat, lng };

export function openMapStore(file: string): MapStore {
  const db = openSqliteDatabase(file, { readOnly: false, walMode: true });
  db.exec(`
    CREATE TABLE IF NOT EXISTS places (
      query TEXT PRIMARY KEY, lat REAL, lng REAL, checkedAt INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS pages (
      bookmarkId TEXT PRIMARY KEY, url TEXT NOT NULL, lat REAL, lng REAL);
    CREATE TABLE IF NOT EXISTS overrides (
      userId TEXT NOT NULL, bookmarkId TEXT NOT NULL, lat REAL, lng REAL,
      hidden INTEGER NOT NULL, PRIMARY KEY (userId, bookmarkId));
  `);

  return {
    getPlace(query) {
      const row = db
        .prepare("SELECT lat, lng, checkedAt FROM places WHERE query = ?")
        .get(query) as (Coords & { checkedAt: number }) | undefined;
      return row && { point: toPoint(row), checkedAt: row.checkedAt };
    },
    putPlace(query, point) {
      db.prepare("INSERT OR REPLACE INTO places VALUES (?, ?, ?, ?)").run(
        query,
        point?.lat ?? null,
        point?.lng ?? null,
        Date.now(),
      );
    },
    getPage(bookmarkId) {
      const row = db
        .prepare("SELECT url, lat, lng FROM pages WHERE bookmarkId = ?")
        .get(bookmarkId) as (Coords & { url: string }) | undefined;
      return row && { url: row.url, point: toPoint(row) };
    },
    putPage(bookmarkId, url, point) {
      db.prepare("INSERT OR REPLACE INTO pages VALUES (?, ?, ?, ?)").run(
        bookmarkId,
        url,
        point?.lat ?? null,
        point?.lng ?? null,
      );
    },
    getOverride(userId, bookmarkId) {
      const row = db
        .prepare(
          "SELECT lat, lng, hidden FROM overrides WHERE userId = ? AND bookmarkId = ?",
        )
        .get(userId, bookmarkId) as (Coords & { hidden: number }) | undefined;
      return row && { point: toPoint(row), hidden: row.hidden === 1 };
    },
    setOverride(userId, bookmarkId, value) {
      if (!value) {
        db.prepare(
          "DELETE FROM overrides WHERE userId = ? AND bookmarkId = ?",
        ).run(userId, bookmarkId);
        return;
      }
      db.prepare("INSERT OR REPLACE INTO overrides VALUES (?, ?, ?, ?, ?)").run(
        userId,
        bookmarkId,
        value.point?.lat ?? null,
        value.point?.lng ?? null,
        value.hidden ? 1 : 0,
      );
    },
    listOverrideIds(userId) {
      const rows = db
        .prepare("SELECT bookmarkId FROM overrides WHERE userId = ?")
        .all(userId) as { bookmarkId: string }[];
      return rows.map((r) => r.bookmarkId);
    },
    close() {
      db.close();
    },
  };
}

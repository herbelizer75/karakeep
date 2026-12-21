import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { bookmarks } from "@karakeep/db/schema";

import type { PlacedBookmark } from "../lib/map/bookmarks";
import type { MapStore } from "../lib/map/store";
import { router, sessionProcedure } from "../index";
import { listPlacedBookmarks, placeQueries } from "../lib/map/bookmarks";
import { GeocoderUnavailable } from "../lib/map/geocode";
import { createPlaceSearch } from "../lib/map/search";
import { mapStorePath, openMapStore } from "../lib/map/store";

let openStore: MapStore | undefined;
const getStore = () => (openStore ??= openMapStore(mapStorePath()));

const searchPlaces = createPlaceSearch({
  fetch: (...args) => fetch(...args),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
});

const zPoint = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const zMapPoint = zPoint.extend({
  bookmarkId: z.string(),
  title: z.string(),
  url: z.string().nullable(),
  source: z.enum(["override", "page", "place", "region"]),
  tags: z.array(z.object({ id: z.string(), name: z.string() })),
  favourited: z.boolean(),
  savedAt: z.number(),
  listIds: z.array(z.string()),
});

const zEntry = z.object({ bookmarkId: z.string(), title: z.string() });

export type MapPoint = z.infer<typeof zMapPoint>;

function locate(
  store: MapStore,
  bookmark: PlacedBookmark,
): Pick<MapPoint, "lat" | "lng" | "source">[] {
  const override = store.getOverride(bookmark.userId, bookmark.id);
  if (override?.point) {
    return [{ ...override.point, source: "override" }];
  }
  const page = store.getPage(bookmark.id);
  if (page?.point && page.url === bookmark.url) {
    return [{ ...page.point, source: "page" }];
  }

  const names = bookmark.tags.map((t) => t.name);
  const regionOnly = !names.some((n) => /^\s*ort:\s*\S/i.test(n));
  return placeQueries(names).flatMap((chain) => {
    for (const query of chain) {
      const point = store.getPlace(query)?.point;
      if (point) {
        return [
          {
            ...point,
            source: regionOnly ? ("region" as const) : ("place" as const),
          },
        ];
      }
    }
    return [];
  });
}

export const mapAppRouter = router({
  get: sessionProcedure
    .output(
      z.object({
        points: z.array(zMapPoint),
        unplaced: z.array(zEntry),
        hidden: z.array(zEntry),
        lists: z.array(z.object({ id: z.string(), name: z.string() })),
      }),
    )
    .query(async ({ ctx }) => {
      const store = getStore();
      const points: MapPoint[] = [];
      const unplaced: z.infer<typeof zEntry>[] = [];
      const hidden: z.infer<typeof zEntry>[] = [];
      const lists = new Map<string, string>();

      const listed = await listPlacedBookmarks(
        ctx.db,
        ctx.user.id,
        store.listOverrideIds(ctx.user.id),
      );
      for (const bookmark of listed) {
        const entry = {
          bookmarkId: bookmark.id,
          title: bookmark.title || bookmark.url || "Ohne Titel",
        };
        if (store.getOverride(ctx.user.id, bookmark.id)?.hidden) {
          hidden.push(entry);
          continue;
        }
        const locations = locate(store, bookmark);
        if (locations.length === 0) {
          unplaced.push(entry);
        }
        for (const location of locations) {
          points.push({
            ...entry,
            ...location,
            url: bookmark.url,
            tags: bookmark.tags,
            favourited: bookmark.favourited,
            savedAt: bookmark.savedAt,
            listIds: bookmark.lists.map((l) => l.id),
          });
          for (const list of bookmark.lists) {
            lists.set(list.id, list.name);
          }
        }
      }
      return {
        points,
        unplaced,
        hidden,
        lists: [...lists]
          .map(([id, name]) => ({ id, name }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      };
    }),

  searchPlaces: sessionProcedure
    .input(z.object({ query: z.string().trim().min(2).max(200) }))
    .output(
      z.array(z.object({ name: z.string(), lat: z.number(), lng: z.number() })),
    )
    .query(async ({ input }) => {
      try {
        return await searchPlaces(input.query);
      } catch (error) {
        if (error instanceof GeocoderUnavailable) {
          throw new TRPCError({
            code: "SERVICE_UNAVAILABLE",
            message: "Place search is unavailable",
          });
        }
        throw error;
      }
    }),

  setOverride: sessionProcedure
    .input(
      z.object({
        bookmarkId: z.string(),
        point: zPoint.nullable(),
        hidden: z.boolean(),
        reset: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [own] = await ctx.db
        .select({ id: bookmarks.id })
        .from(bookmarks)
        .where(
          and(
            eq(bookmarks.id, input.bookmarkId),
            eq(bookmarks.userId, ctx.user.id),
          ),
        );
      if (!own) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Bookmark not found",
        });
      }
      getStore().setOverride(
        ctx.user.id,
        input.bookmarkId,
        input.reset ? null : { point: input.point, hidden: input.hidden },
      );
    }),
});

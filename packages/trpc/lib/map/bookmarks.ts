import { and, eq, like, or } from "drizzle-orm";

import type { DB } from "@karakeep/db";
import { bookmarks, bookmarkTags, tagsOnBookmarks } from "@karakeep/db/schema";

import { parsePlaceTags } from "./extract";

export interface PlacedBookmark {
  userId: string;
  id: string;
  title: string | null;
  url: string | null;
  tags: { id: string; name: string }[];
  favourited: boolean;
  /** Milliseconds since epoch. */
  savedAt: number;
  /** Manual lists the bookmark is in. */
  lists: { id: string; name: string }[];
}

/**
 * Bookmarks carrying at least one "Ort:" or "Region:" tag, plus those in
 * alsoIds, with all their tags.
 */
export async function listPlacedBookmarks(
  db: DB,
  userId?: string,
  alsoIds: string[] = [],
): Promise<PlacedBookmark[]> {
  const placed = db
    .select({ id: tagsOnBookmarks.bookmarkId })
    .from(bookmarkTags)
    .innerJoin(tagsOnBookmarks, eq(tagsOnBookmarks.tagId, bookmarkTags.id))
    .where(
      and(
        userId ? eq(bookmarkTags.userId, userId) : undefined,
        or(
          like(bookmarkTags.name, "Ort:%"),
          like(bookmarkTags.name, "Region:%"),
        ),
      ),
    );

  const rows = await db.query.bookmarks.findMany({
    where: (b, { inArray }) =>
      and(
        userId ? eq(bookmarks.userId, userId) : undefined,
        or(inArray(b.id, placed), inArray(b.id, alsoIds)),
      ),
    columns: {
      id: true,
      userId: true,
      title: true,
      favourited: true,
      createdAt: true,
    },
    with: {
      link: { columns: { url: true, title: true } },
      bookmarksInLists: {
        columns: {},
        with: { list: { columns: { id: true, name: true, type: true } } },
      },
      tagsOnBookmarks: {
        columns: {},
        with: { tag: { columns: { id: true, name: true } } },
      },
    },
  });

  return rows.map((row) => ({
    userId: row.userId,
    id: row.id,
    title: row.title ?? row.link?.title ?? null,
    url: row.link?.url ?? null,
    tags: row.tagsOnBookmarks.map((t) => t.tag),
    favourited: !!row.favourited,
    savedAt: row.createdAt.getTime(),
    lists: row.bookmarksInLists
      .filter((m) => m.list.type === "manual")
      .map((m) => ({ id: m.list.id, name: m.list.name })),
  }));
}

/** For each place of a bookmark, the search queries to try in order. */
export function placeQueries(tags: string[]): string[][] {
  const { orte, region } = parsePlaceTags(tags);
  if (orte.length === 0) {
    return region ? [[region]] : [];
  }
  return orte.map((ort) => (region ? [`${ort} @ ${region}`, ort] : [ort]));
}

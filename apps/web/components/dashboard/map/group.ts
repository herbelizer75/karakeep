import type { MapPoint } from "@karakeep/trpc/routers/map";

export interface PointGroup {
  key: string;
  lat: number;
  lng: number;
  points: MapPoint[];
}

export interface MapFilter {
  tag: string;
  listId: string;
  favourite: boolean;
  /** Only bookmarks saved within this many days; 0 means any time. */
  days: number;
}

export const NO_FILTER: MapFilter = {
  tag: "",
  listId: "",
  favourite: false,
  days: 0,
};

export function filterPoints(
  points: MapPoint[],
  filter: MapFilter,
  now: number,
): MapPoint[] {
  const since = filter.days > 0 ? now - filter.days * 24 * 60 * 60 * 1000 : 0;
  return points.filter(
    (p) =>
      (!filter.tag || p.tags.some((t) => t.name === filter.tag)) &&
      (!filter.listId || p.listIds.includes(filter.listId)) &&
      (!filter.favourite || p.favourited) &&
      p.savedAt >= since,
  );
}

export function groupPoints(
  points: MapPoint[],
  tag: string | null,
): PointGroup[] {
  const groups = new Map<string, PointGroup>();
  for (const point of points) {
    if (tag && !point.tags.some((t) => t.name === tag)) {
      continue;
    }
    const key = `${point.lat.toFixed(4)},${point.lng.toFixed(4)}`;
    const group = groups.get(key);
    if (group) {
      group.points.push(point);
    } else {
      groups.set(key, {
        key,
        lat: point.lat,
        lng: point.lng,
        points: [point],
      });
    }
  }
  return [...groups.values()];
}

export interface ViewBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

/** The bookmarks visible on the map, the ones nearest to its centre first. */
export function pointsInView(
  groups: PointGroup[],
  { south, west, north, east }: ViewBounds,
): MapPoint[] {
  const width = east - west;
  // Degrees east of the western edge; the view may reach across the date line.
  const offset = (lng: number) => (((lng - west) % 360) + 360) % 360;
  const distance = (g: PointGroup) =>
    (g.lat - (south + north) / 2) ** 2 + (offset(g.lng) - width / 2) ** 2;

  const inside = groups
    .filter(
      (g) =>
        g.lat >= south &&
        g.lat <= north &&
        (width >= 360 || offset(g.lng) <= width),
    )
    .sort((a, b) => distance(a) - distance(b))
    .flatMap((g) => g.points);
  return [...new Map(inside.map((p) => [p.bookmarkId, p])).values()];
}

import type { MapPoint } from "@karakeep/trpc/routers/map";

export interface PointGroup {
  key: string;
  lat: number;
  lng: number;
  points: MapPoint[];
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

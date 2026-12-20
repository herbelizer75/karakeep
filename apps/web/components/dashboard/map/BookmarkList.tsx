"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import BookmarkCard from "@/components/dashboard/bookmarks/BookmarkCard";
import { BookmarkLayoutOverride } from "@/components/dashboard/bookmarks/layoutOverride";
import LoadingSpinner from "@/components/ui/spinner";
import { useQuery } from "@tanstack/react-query";
import { useInView } from "react-intersection-observer";

import type { MapPoint } from "@karakeep/trpc/routers/map";
import { useTRPC } from "@karakeep/shared-react/trpc";

const PAGE = 20;

function Row({ point, extra }: { point: MapPoint; extra?: ReactNode }) {
  const api = useTRPC();
  const { data, isPending } = useQuery(
    api.bookmarks.getBookmark.queryOptions({ bookmarkId: point.bookmarkId }),
  );
  if (isPending) {
    return (
      <li className="rounded-lg border bg-card p-3 text-sm">{point.title}</li>
    );
  }
  // Deleted since the map data was loaded.
  if (!data) {
    return null;
  }
  return (
    <li className="rounded-lg border bg-card">
      <BookmarkCard bookmark={data} />
      {extra}
    </li>
  );
}

/** Karakeep's own list rows for the given points, loaded as one scrolls. */
export default function BookmarkList({
  points,
  extra,
}: {
  points: MapPoint[];
  extra?: (point: MapPoint) => ReactNode;
}) {
  const [count, setCount] = useState(PAGE);
  const { ref, inView } = useInView();
  useEffect(() => {
    if (inView) {
      setCount((c) => c + PAGE);
    }
  }, [inView]);

  return (
    <BookmarkLayoutOverride.Provider value="list">
      <ul className="flex flex-col gap-2">
        {points.slice(0, count).map((point) => (
          <Row key={point.bookmarkId} point={point} extra={extra?.(point)} />
        ))}
      </ul>
      {points.length > count && (
        <div ref={ref} className="flex justify-center py-3">
          <LoadingSpinner />
        </div>
      )}
    </BookmarkLayoutOverride.Provider>
  );
}

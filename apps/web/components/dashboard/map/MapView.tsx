"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useTRPC } from "@karakeep/shared-react/trpc";

import BookmarkList from "./BookmarkList";
import type { PointGroup, ViewBounds } from "./group";
import { filterPoints, groupPoints, NO_FILTER, pointsInView } from "./group";
import type { MapFilter } from "./group";
import MapFilterBar from "./MapFilterBar";
import PlacePanel from "./PlacePanel";

const MapCanvas = dynamic(() => import("./MapCanvas"), { ssr: false });

export default function MapView() {
  const { t } = useTranslation();
  const api = useTRPC();
  const queryClient = useQueryClient();
  const { data, error } = useQuery(api.map.get.queryOptions());
  const { mutate } = useMutation(
    api.map.setOverride.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(api.map.get.queryFilter()),
    }),
  );
  const [filter, setFilter] = useState<MapFilter>(NO_FILTER);
  // Fixed when the page opens: "last 30 days" is measured from then.
  const [now] = useState(() => Date.now());
  const [selected, setSelected] = useState<string | null>(null);
  const [movingKey, setMovingKey] = useState<string | null>(null);
  const [center, setCenter] = useState<[number, number] | null>(null);
  const [locationDenied, setLocationDenied] = useState(false);
  const [view, setView] = useState<ViewBounds | null>(null);

  const groups = useMemo(
    () => groupPoints(filterPoints(data?.points ?? [], filter, now), null),
    [data, filter, now],
  );
  const tags = useMemo(
    () =>
      [
        ...new Set(
          data?.points.flatMap((p) => p.tags.map((x) => x.name)) ?? [],
        ),
      ].sort((a, b) => a.localeCompare(b)),
    [data],
  );
  const group = groups.find((g) => g.key === selected);
  const listed = useMemo(
    () => group?.points ?? (view ? pointsInView(groups, view) : []),
    [group, groups, view],
  );

  // Moving the map shows what is in view again instead of the last place.
  const onView = useCallback((bounds: ViewBounds) => {
    setView(bounds);
    setSelected(null);
    setMovingKey(null);
  }, []);

  const onMoved = useCallback(
    (moved: PointGroup, lat: number, lng: number) => {
      for (const p of moved.points) {
        mutate({
          bookmarkId: p.bookmarkId,
          point: { lat, lng },
          hidden: false,
        });
      }
      setMovingKey(null);
      setSelected(null);
    },
    [mutate],
  );

  const locate = () =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocationDenied(false);
        setCenter([coords.latitude, coords.longitude]);
      },
      () => setLocationDenied(true),
    );

  if (error) {
    return <p className="text-destructive">{error.message}</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <MapFilterBar
          filter={filter}
          onChange={setFilter}
          tags={tags}
          lists={data?.lists ?? []}
        />
        <Button variant="outline" size="sm" onClick={locate}>
          {t("map.near_me")}
        </Button>
        {locationDenied && (
          <span className="text-sm text-muted-foreground">
            {t("map.location_denied")}
          </span>
        )}
      </div>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,30rem)]">
        <MapCanvas
          groups={groups}
          movingKey={movingKey}
          center={center}
          onSelect={setSelected}
          onMoved={onMoved}
          onView={onView}
          fitKey={JSON.stringify(filter)}
        />
        <section
          aria-label={t("map.in_view")}
          className="flex min-w-0 flex-col gap-2 lg:h-[calc(100dvh-14rem)] lg:min-h-80 lg:overflow-y-auto"
        >
          <h2 className="text-sm font-medium">
            {group ? t("map.at_place") : t("map.in_view")} ({listed.length})
          </h2>
          {group && (
            <PlacePanel
              group={group}
              moving={movingKey === group.key}
              onMove={() =>
                setMovingKey(movingKey === group.key ? null : group.key)
              }
              onClose={() => {
                setSelected(null);
                setMovingKey(null);
              }}
            />
          )}
          {data && data.points.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("map.empty")}</p>
          ) : (
            data &&
            listed.length === 0 && (
              <p className="text-sm text-muted-foreground">
                {t("map.nothing_in_view")}
              </p>
            )
          )}
          <BookmarkList
            key={selected ?? "view"}
            points={listed}
            extra={(point) =>
              (group || point.source === "region") && (
                <div className="flex flex-wrap items-center gap-2 border-t px-3 py-1">
                  {point.source === "region" && (
                    <span className="text-xs text-muted-foreground">
                      {t("map.approximate")}
                    </span>
                  )}
                  {group && point.source === "override" && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        mutate({
                          bookmarkId: point.bookmarkId,
                          point: null,
                          hidden: false,
                          reset: true,
                        })
                      }
                    >
                      {t("map.reset")}
                    </Button>
                  )}
                  {group && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ms-auto"
                      onClick={() =>
                        mutate({
                          bookmarkId: point.bookmarkId,
                          point: null,
                          hidden: true,
                        })
                      }
                    >
                      {t("map.hide")}
                    </Button>
                  )}
                </div>
              )
            }
          />
        </section>
      </div>
      {!!data?.unplaced.length && (
        <details>
          <summary className="cursor-pointer text-sm">
            {t("map.unplaced")} ({data.unplaced.length})
          </summary>
          <ul className="mt-2 flex flex-col gap-1">
            {data.unplaced.map((entry) => (
              <li key={entry.bookmarkId}>
                <Link
                  href={`/dashboard/preview/${entry.bookmarkId}`}
                  className="hover:underline"
                >
                  {entry.title}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
      {!!data?.hidden.length && (
        <details>
          <summary className="cursor-pointer text-sm">
            {t("map.hidden")} ({data.hidden.length})
          </summary>
          <ul className="mt-2 flex flex-col gap-1">
            {data.hidden.map((entry) => (
              <li key={entry.bookmarkId} className="flex items-center gap-2">
                <span>{entry.title}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    mutate({
                      bookmarkId: entry.bookmarkId,
                      point: null,
                      hidden: false,
                      reset: true,
                    })
                  }
                >
                  {t("map.reset")}
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

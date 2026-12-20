"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useTRPC } from "@karakeep/shared-react/trpc";

import type { PointGroup } from "./group";
import { groupPoints } from "./group";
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
  const [tag, setTag] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [movingKey, setMovingKey] = useState<string | null>(null);
  const [center, setCenter] = useState<[number, number] | null>(null);
  const [locationDenied, setLocationDenied] = useState(false);

  const groups = useMemo(
    () => groupPoints(data?.points ?? [], tag || null),
    [data, tag],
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
        <select
          value={tag}
          onChange={(e) => setTag(e.target.value)}
          aria-label={t("map.filter")}
          className="h-9 max-w-full rounded-md border bg-background px-2 text-sm"
        >
          <option value="">{t("map.all_tags")}</option>
          {tags.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <Button variant="outline" size="sm" onClick={locate}>
          {t("map.near_me")}
        </Button>
        {locationDenied && (
          <span className="text-sm text-muted-foreground">
            {t("map.location_denied")}
          </span>
        )}
      </div>
      <MapCanvas
        groups={groups}
        movingKey={movingKey}
        center={center}
        onSelect={setSelected}
        onMoved={onMoved}
      />
      {data && data.points.length === 0 && (
        <p className="text-sm text-muted-foreground">{t("map.empty")}</p>
      )}
      {group && (
        <PlacePanel
          group={group}
          moving={movingKey === group.key}
          onMove={() =>
            setMovingKey(movingKey === group.key ? null : group.key)
          }
          onHide={(bookmarkId) =>
            mutate({ bookmarkId, point: null, hidden: true })
          }
          onReset={(bookmarkId) =>
            mutate({ bookmarkId, point: null, hidden: false, reset: true })
          }
        />
      )}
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

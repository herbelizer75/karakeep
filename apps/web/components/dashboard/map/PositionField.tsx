"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useTRPC } from "@karakeep/shared-react/trpc";

const PositionMap = dynamic(() => import("./PositionMap"), { ssr: false });

/** The bookmark's place on the map, inside the edit dialog. Saves at once. */
export default function PositionField({ bookmarkId }: { bookmarkId: string }) {
  const { t } = useTranslation();
  const api = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useQuery(api.map.get.queryOptions());
  const { mutate } = useMutation(
    api.map.setOverride.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(api.map.get.queryFilter()),
    }),
  );
  const [open, setOpen] = useState(false);
  const points = useMemo(
    () => data?.points.filter((p) => p.bookmarkId === bookmarkId) ?? [],
    [data, bookmarkId],
  );

  if (!data) {
    return null;
  }
  const hidden = data.hidden.some((h) => h.bookmarkId === bookmarkId);
  const moved = points.some((p) => p.source === "override");
  const reset = () =>
    mutate({ bookmarkId, point: null, hidden: false, reset: true });

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium leading-none">{t("map.position")}</p>
      {hidden ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {t("map.is_hidden")}
          <Button type="button" variant="outline" size="sm" onClick={reset}>
            {t("map.reset")}
          </Button>
        </div>
      ) : points.length === 0 && !open ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpen(true)}
        >
          {t("map.set_position")}
        </Button>
      ) : (
        <>
          <PositionMap
            points={points}
            onPick={(lat, lng) =>
              mutate({ bookmarkId, point: { lat, lng }, hidden: false })
            }
          />
          <p className="text-sm text-muted-foreground">
            {t("map.position_hint")}
          </p>
          <div className="flex flex-wrap gap-2">
            {moved && (
              <Button type="button" variant="outline" size="sm" onClick={reset}>
                {t("map.reset")}
              </Button>
            )}
            {points.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  mutate({ bookmarkId, point: null, hidden: true })
                }
              >
                {t("map.hide")}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

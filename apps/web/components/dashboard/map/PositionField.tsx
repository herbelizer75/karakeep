"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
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
  const [text, setText] = useState("");
  const [submitted, setSubmitted] = useState("");
  const search = useQuery({
    ...api.map.searchPlaces.queryOptions({ query: submitted }),
    enabled: submitted.length >= 2,
    retry: false,
    staleTime: Infinity,
  });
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
          <div className="flex gap-2">
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  // The edit dialog is a form of its own: don't submit it.
                  e.preventDefault();
                  setSubmitted(text.trim());
                }
              }}
              placeholder={t("map.search_place")}
              aria-label={t("map.search_place")}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSubmitted(text.trim())}
            >
              {t("map.search_button")}
            </Button>
          </div>
          {submitted.length >= 2 && search.isError && (
            <p className="text-sm text-destructive">{t("map.search_failed")}</p>
          )}
          {search.data && search.data.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {t("map.search_none")}
            </p>
          )}
          {search.data && search.data.length > 0 && (
            <ul className="max-h-32 overflow-y-auto rounded-md border text-sm">
              {search.data.map((hit) => (
                <li key={`${hit.lat},${hit.lng}`}>
                  <button
                    type="button"
                    className="w-full px-2 py-1.5 text-left hover:bg-accent"
                    onClick={() => {
                      mutate({
                        bookmarkId,
                        point: { lat: hit.lat, lng: hit.lng },
                        hidden: false,
                      });
                      setSubmitted("");
                    }}
                  >
                    {hit.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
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

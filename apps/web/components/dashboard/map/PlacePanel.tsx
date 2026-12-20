import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n/client";
import { ExternalLink } from "lucide-react";

import type { PointGroup } from "./group";

export default function PlacePanel({
  group,
  moving,
  onMove,
  onHide,
  onReset,
}: {
  group: PointGroup;
  moving: boolean;
  onMove: () => void;
  onHide: (bookmarkId: string) => void;
  onReset: (bookmarkId: string) => void;
}) {
  const { t } = useTranslation();
  const placeTags = new Map(
    group.points
      .flatMap((p) => p.tags)
      .filter((tag) => /^\s*(ort|region):/i.test(tag.name))
      .map((tag) => [tag.id, tag.name]),
  );

  return (
    <div className="flex flex-col gap-3 rounded-md border p-4">
      <div className="flex flex-wrap items-center gap-2">
        {[...placeTags].map(([id, name]) => (
          <Link
            key={id}
            href={`/dashboard/tags/${id}`}
            className="rounded-full border bg-background px-3 py-1 text-sm hover:underline"
          >
            {name}
          </Link>
        ))}
        <Button variant="outline" size="sm" onClick={onMove}>
          {moving ? t("map.cancel_move") : t("map.move")}
        </Button>
      </div>
      {moving && (
        <p className="text-sm text-muted-foreground">{t("map.move_hint")}</p>
      )}
      <ul className="flex flex-col divide-y">
        {group.points.map((point) => (
          <li
            key={point.bookmarkId}
            className="flex flex-wrap items-center gap-2 py-2"
          >
            <Link
              href={`/dashboard/preview/${point.bookmarkId}`}
              className="min-w-0 flex-1 break-words font-medium hover:underline"
            >
              {point.title}
            </Link>
            {point.source === "region" && (
              <span className="text-xs text-muted-foreground">
                {t("map.approximate")}
              </span>
            )}
            {point.url && /^https?:/i.test(point.url) && (
              <a
                href={point.url}
                target="_blank"
                rel="noreferrer"
                aria-label={t("map.open_page")}
              >
                <ExternalLink size={16} />
              </a>
            )}
            {point.source === "override" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onReset(point.bookmarkId)}
              >
                {t("map.reset")}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onHide(point.bookmarkId)}
            >
              {t("map.hide")}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

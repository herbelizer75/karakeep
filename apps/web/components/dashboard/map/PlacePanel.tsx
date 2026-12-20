import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/lib/i18n/client";

import type { PointGroup } from "./group";

/** The selected marker: its place tags and what can be done with the marker. */
export default function PlacePanel({
  group,
  moving,
  onMove,
  onClose,
}: {
  group: PointGroup;
  moving: boolean;
  onMove: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const placeTags = new Map(
    group.points
      .flatMap((p) => p.tags)
      .filter((tag) => /^\s*(ort|region):/i.test(tag.name))
      .map((tag) => [tag.id, tag.name]),
  );

  return (
    <div className="flex flex-col gap-2">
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
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t("map.show_all")}
        </Button>
      </div>
      {moving && (
        <p className="text-sm text-muted-foreground">{t("map.move_hint")}</p>
      )}
    </div>
  );
}

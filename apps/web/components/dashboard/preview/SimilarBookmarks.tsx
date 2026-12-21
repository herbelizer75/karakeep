"use client";

import Link from "next/link";
import { useTranslation } from "@/lib/i18n/client";
import { useQuery } from "@tanstack/react-query";

import { useTRPC } from "@karakeep/shared-react/trpc";
import { getBookmarkTitle } from "@karakeep/shared/utils/bookmarkUtils";

function Row({ bookmarkId }: { bookmarkId: string }) {
  const api = useTRPC();
  const { data } = useQuery(
    api.bookmarks.getBookmark.queryOptions({ bookmarkId }),
  );
  if (!data) {
    return null;
  }
  return (
    <li>
      <Link
        href={`/dashboard/preview/${bookmarkId}`}
        className="block truncate rounded-md px-2 py-1 text-sm hover:bg-accent"
        title={getBookmarkTitle(data) ?? undefined}
      >
        {getBookmarkTitle(data) || data.id}
      </Link>
    </li>
  );
}

/** Bookmarks close in meaning to this one; hidden when there are none. */
export default function SimilarBookmarks({
  bookmarkId,
}: {
  bookmarkId: string;
}) {
  const { t } = useTranslation();
  const api = useTRPC();
  const { data } = useQuery(
    api.similar.get.queryOptions({ bookmarkId }, { staleTime: 60_000 }),
  );
  if (!data || data.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {t("map.similar")}
      </p>
      <ul className="-mx-2">
        {data.map((hit) => (
          <Row key={hit.bookmarkId} bookmarkId={hit.bookmarkId} />
        ))}
      </ul>
    </div>
  );
}

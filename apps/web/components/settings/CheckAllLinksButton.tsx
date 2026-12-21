"use client";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useSession } from "@/lib/auth/client";
import { useTranslation } from "@/lib/i18n/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";

import { useTRPC } from "@karakeep/shared-react/trpc";

/** Admins only: fetches every saved link again, without AI, to find dead ones. */
export default function CheckAllLinksButton() {
  const { t } = useTranslation();
  const api = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const { mutate, isPending } = useMutation(
    api.admin.recrawlLinks.mutationOptions({
      onSuccess: () => {
        toast({ description: t("settings.broken_links.check_started") });
        // The page lists what the crawler found; refresh it as results come in.
        const refresh = () =>
          queryClient.invalidateQueries(
            api.bookmarks.getBrokenLinks.queryFilter(),
          );
        for (const delay of [15_000, 60_000, 180_000]) {
          setTimeout(refresh, delay);
        }
      },
      onError: (e) => toast({ variant: "destructive", description: e.message }),
    }),
  );

  if (session?.user.role !== "admin") {
    return null;
  }
  return (
    <Button
      variant="outline"
      disabled={isPending}
      onClick={() => mutate({ crawlStatus: "all", runInference: false })}
    >
      <RefreshCw className="size-4" />
      {t("settings.broken_links.check_all")}
    </Button>
  );
}

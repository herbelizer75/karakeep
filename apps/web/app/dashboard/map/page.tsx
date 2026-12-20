import type { Metadata } from "next";
import MapView from "@/components/dashboard/map/MapView";
import { PageHeader } from "@/components/ui/page-header";
import { useTranslation } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  // oxlint-disable-next-line rules-of-hooks
  const { t } = await useTranslation();
  return {
    title: `${t("common.map")} | Karakeep`,
  };
}

export default async function MapPage() {
  // oxlint-disable-next-line rules-of-hooks
  const { t } = await useTranslation();
  return (
    <div data-map-page className="flex flex-col gap-4">
      {/* The list next to the map needs the width the container would leave empty. */}
      <style>{".container:has(> [data-map-page]){max-width:none}"}</style>
      <PageHeader title={t("common.map")} />
      <MapView />
    </div>
  );
}

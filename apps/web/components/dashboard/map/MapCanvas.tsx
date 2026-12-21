"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";

import "leaflet.markercluster";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";

import type { PointGroup, ViewBounds } from "./group";
import { addTiles, pin } from "./pin";

export default function MapCanvas({
  groups,
  movingKey,
  center,
  onSelect,
  onMoved,
  onView,
  fitKey,
}: {
  groups: PointGroup[];
  movingKey: string | null;
  center: [number, number] | null;
  onSelect: (key: string) => void;
  onMoved: (group: PointGroup, lat: number, lng: number) => void;
  onView: (bounds: ViewBounds) => void;
  // Changes when the filter changes: the map then zooms to the new hits.
  fitKey: string;
}) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>(null);
  const layer = useRef<L.MarkerClusterGroup>(null);
  const fitted = useRef<string | null>(null);

  useEffect(() => {
    const created = L.map(element.current!).setView([50.1, 8.2], 7);
    addTiles(created);
    layer.current = L.markerClusterGroup().addTo(created);
    const report = () => {
      const bounds = created.getBounds();
      onView({
        south: bounds.getSouth(),
        west: bounds.getWest(),
        north: bounds.getNorth(),
        east: bounds.getEast(),
      });
    };
    created.on("moveend", report);
    report();
    // Leaflet only notices window resizes, not the layout changing around it.
    const resized = new ResizeObserver(() => created.invalidateSize());
    resized.observe(element.current!);
    map.current = created;
    return () => {
      resized.disconnect();
      created.remove();
      map.current = null;
      fitted.current = null;
    };
  }, [onView]);

  useEffect(() => {
    if (!map.current || !layer.current) {
      return;
    }
    layer.current.clearLayers();
    for (const group of groups) {
      const moving = group.key === movingKey;
      const marker = L.marker([group.lat, group.lng], {
        icon: pin(String(group.points.length), moving),
        draggable: moving,
        title: group.points.map((p) => p.title).join("\n"),
      });
      marker.on("click", () => onSelect(group.key));
      marker.on("dragend", () => {
        const { lat, lng } = marker.getLatLng().wrap();
        onMoved(group, lat, lng);
      });
      layer.current.addLayer(marker);
    }
    if (fitted.current !== fitKey && groups.length > 0) {
      map.current.fitBounds(L.latLngBounds(groups.map((g) => [g.lat, g.lng])), {
        padding: [30, 30],
        maxZoom: 11,
      });
      fitted.current = fitKey;
    }
  }, [groups, movingKey, onSelect, onMoved, fitKey]);

  useEffect(() => {
    if (center) {
      map.current?.setView(center, 11);
    }
  }, [center]);

  return (
    <div
      ref={element}
      className="isolate h-[65vh] min-h-80 w-full rounded-md border lg:h-[calc(100dvh-14rem)]"
    />
  );
}

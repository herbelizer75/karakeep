"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";

import "leaflet.markercluster";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";

import type { PointGroup } from "./group";

const icon = (count: number, moving: boolean) =>
  L.divIcon({
    className: "",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="width:28px;height:28px;border-radius:50%;background:${
      moving ? "#ea580c" : "#2563eb"
    };color:#fff;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;font-size:12px">${count}</div>`,
  });

export default function MapCanvas({
  groups,
  movingKey,
  center,
  onSelect,
  onMoved,
}: {
  groups: PointGroup[];
  movingKey: string | null;
  center: [number, number] | null;
  onSelect: (key: string) => void;
  onMoved: (group: PointGroup, lat: number, lng: number) => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>(null);
  const layer = useRef<L.MarkerClusterGroup>(null);
  const fitted = useRef(false);

  useEffect(() => {
    const created = L.map(element.current!).setView([50.1, 8.2], 7);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      referrerPolicy: "strict-origin-when-cross-origin",
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende',
    }).addTo(created);
    layer.current = L.markerClusterGroup().addTo(created);
    map.current = created;
    return () => {
      created.remove();
      map.current = null;
      fitted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!map.current || !layer.current) {
      return;
    }
    layer.current.clearLayers();
    for (const group of groups) {
      const moving = group.key === movingKey;
      const marker = L.marker([group.lat, group.lng], {
        icon: icon(group.points.length, moving),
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
    if (!fitted.current && groups.length > 0) {
      map.current.fitBounds(L.latLngBounds(groups.map((g) => [g.lat, g.lng])), {
        padding: [30, 30],
        maxZoom: 11,
      });
      fitted.current = true;
    }
  }, [groups, movingKey, onSelect, onMoved]);

  useEffect(() => {
    if (center) {
      map.current?.setView(center, 11);
    }
  }, [center]);

  return (
    <div
      ref={element}
      className="isolate h-[65vh] min-h-80 w-full rounded-md border"
    />
  );
}

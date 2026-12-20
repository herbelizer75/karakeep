"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";

import "leaflet/dist/leaflet.css";

import { addTiles, pin } from "./pin";

/** Shows where one bookmark sits; dragging or clicking picks a new place. */
export default function PositionMap({
  points,
  onPick,
}: {
  points: { lat: number; lng: number }[];
  onPick: (lat: number, lng: number) => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>(null);
  const markers = useRef<L.LayerGroup>(null);
  const framed = useRef(false);
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    // The wheel scrolls the dialog the map sits in.
    const created = L.map(element.current!, { scrollWheelZoom: false });
    created.setView([50.1, 8.2], 7);
    addTiles(created);
    markers.current = L.layerGroup().addTo(created);
    created.on("click", (e) => {
      const { lat, lng } = e.latlng.wrap();
      pick.current(lat, lng);
    });
    // The dialog is still animating open when the map is created.
    const resized = new ResizeObserver(() => created.invalidateSize());
    resized.observe(element.current!);
    map.current = created;
    return () => {
      resized.disconnect();
      created.remove();
      map.current = null;
      framed.current = false;
    };
  }, []);

  useEffect(() => {
    if (!map.current || !markers.current) {
      return;
    }
    markers.current.clearLayers();
    for (const point of points) {
      const marker = L.marker([point.lat, point.lng], {
        icon: pin(""),
        draggable: true,
      });
      marker.on("dragend", () => {
        const { lat, lng } = marker.getLatLng().wrap();
        pick.current(lat, lng);
      });
      markers.current.addLayer(marker);
    }
    if (!framed.current && points.length > 0) {
      map.current.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), {
        padding: [30, 30],
        maxZoom: 12,
      });
      framed.current = true;
    } else if (
      points.length > 0 &&
      !map.current.getBounds().contains([points[0].lat, points[0].lng])
    ) {
      // A place picked from the search lies outside the current view.
      map.current.setView([points[0].lat, points[0].lng], 11);
    }
  }, [points]);

  return (
    <div ref={element} className="isolate h-56 w-full rounded-md border" />
  );
}

// src/components/driver/TripMap.tsx
"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

interface TripMapProps {
  origin?: { lat: number; lng: number } | null;
  destination?: { lat: number; lng: number } | null;
  routeGeometry?: Array<[number, number]> | null;
  className?: string;
}

export default function TripMap({ origin, destination, routeGeometry, className = "h-64" }: TripMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<unknown>(null);
  const layersRef = useRef<unknown[]>([]);

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;

    let mounted = true;

    (async () => {
      const L = (await import("leaflet")).default;
      if (!mounted || !mapRef.current) return;

      // Default center: Nairobi
      const center: [number, number] = origin ? [origin.lat, origin.lng] : [-1.2921, 36.8219];
      const map = L.map(mapRef.current).setView(center, 12);
      mapInstanceRef.current = map;

      L.tileLayer(
        `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY}`,
        {
          attribution: '© OpenStreetMap contributors © Geoapify',
          maxZoom: 19,
        }
      ).addTo(map);
    })();

    return () => {
      mounted = false;
      if (mapInstanceRef.current) {
        (mapInstanceRef.current as { remove: () => void }).remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Update markers/route when props change
  useEffect(() => {
    if (!mapInstanceRef.current) return;

    (async () => {
      const L = (await import("leaflet")).default;
      const map = mapInstanceRef.current as {
        removeLayer: (l: unknown) => void;
        fitBounds: (b: unknown, opts?: unknown) => void;
      };

      // Clear old layers
      layersRef.current.forEach((layer) => map.removeLayer(layer));
      layersRef.current = [];

      const bounds: Array<[number, number]> = [];

      // Origin marker
      if (origin) {
        const marker = L.circleMarker([origin.lat, origin.lng], {
          radius: 8,
          color: "#2563eb",
          fillColor: "#3b82f6",
          fillOpacity: 1,
          weight: 2,
        }).addTo(map as unknown as L.Map);
        marker.bindTooltip("Origin", { permanent: false });
        layersRef.current.push(marker);
        bounds.push([origin.lat, origin.lng]);
      }

      // Destination marker
      if (destination) {
        const marker = L.circleMarker([destination.lat, destination.lng], {
          radius: 8,
          color: "#dc2626",
          fillColor: "#ef4444",
          fillOpacity: 1,
          weight: 2,
        }).addTo(map as unknown as L.Map);
        marker.bindTooltip("Destination", { permanent: false });
        layersRef.current.push(marker);
        bounds.push([destination.lat, destination.lng]);
      }

      // Route polyline
      if (routeGeometry && routeGeometry.length > 1) {
        const polyline = L.polyline(routeGeometry, {
          color: "#10b981",
          weight: 4,
          opacity: 0.8,
        }).addTo(map as unknown as L.Map);
        layersRef.current.push(polyline);
        routeGeometry.forEach((p) => bounds.push(p));
      }

      // Fit bounds
      if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [40, 40] });
      }
    })();
  }, [origin, destination, routeGeometry]);

  return <div ref={mapRef} className={`w-full rounded-lg ${className}`} />;
}
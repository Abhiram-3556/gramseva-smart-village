import React, { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import { MapPin, Truck } from 'lucide-react';
import { Language, RouteWaypoint } from '../utils/gramseva';
import { ComplaintRecord, VehicleRecord } from '../types';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

interface RoutePolylineProps {
  points: ReadonlyArray<{ lat: number; lng: number }>;
  strokeColor?: string;
}

interface MapsPolylineInstance {
  setMap(map: unknown | null): void;
}

interface GoogleMapsGlobal {
  maps?: {
    Polyline?: new (opts: {
      path: Array<{ lat: number; lng: number }>;
      geodesic: boolean;
      strokeColor: string;
      strokeOpacity: number;
      strokeWeight: number;
      map: unknown;
    }) => MapsPolylineInstance;
  };
}

function RoutePolyline({ points, strokeColor = '#0284C7' }: RoutePolylineProps) {
  const map = useMap();
  const polylineRef = useRef<MapsPolylineInstance | null>(null);
  const pathKey = points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join('|');

  useEffect(() => {
    const g = (window as unknown as { google?: GoogleMapsGlobal }).google;
    const PolylineCtor = g?.maps?.Polyline;
    if (!map || !PolylineCtor) return;

    if (polylineRef.current) {
      polylineRef.current.setMap(null);
      polylineRef.current = null;
    }

    if (points.length < 2) return;

    const line = new PolylineCtor({
      path: points.map((p) => ({ lat: p.lat, lng: p.lng })),
      geodesic: true,
      strokeColor,
      strokeOpacity: 0.88,
      strokeWeight: 4,
      map,
    });
    polylineRef.current = line;

    return () => {
      line.setMap(null);
      polylineRef.current = null;
    };
  }, [map, pathKey, strokeColor]);

  return null;
}

export interface GramSevaMapProps {
  lang: Language;
  center: { lat: number; lng: number };
  zoom?: number;
  heightClass?: string;
  interactivePin?: { lat: number; lng: number } | null;
  onSelectPosition?: (pos: { lat: number; lng: number }) => void;
  complaints?: ComplaintRecord[];
  vehicles?: VehicleRecord[];
  routeWaypoints?: RouteWaypoint[];
  highlightedStop?: { lat: number; lng: number } | null;
}

export function GramSevaMap({
  lang,
  center,
  zoom = 14,
  heightClass = 'h-[360px]',
  interactivePin,
  onSelectPosition,
  complaints = [],
  vehicles = [],
  routeWaypoints = [],
  highlightedStop,
}: GramSevaMapProps) {
  const [selectedComplaint, setSelectedComplaint] = useState<ComplaintRecord | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleRecord | null>(null);

  if (!MAPS_API_KEY) {
    return (
      <div
        className={`${heightClass} w-full rounded-xl border border-[#DCE8EF] bg-[#F0F8FF] flex flex-col items-center justify-center p-6 text-center`}
      >
        <MapPin className="w-8 h-8 text-[#0284C7] mb-2" />
        <p className="text-sm font-semibold text-[#0F241D]">
          {lang === 'kn' ? 'Google ನಕ್ಷೆ ಲಭ್ಯವಿಲ್ಲ' : 'Google Maps API key is not configured'}
        </p>
        <p className="text-xs text-[#475D56] mt-1 font-mono tabular-nums">
          {center.lat.toFixed(5)}, {center.lng.toFixed(5)}
        </p>
      </div>
    );
  }

  return (
    <div
      data-testid="gramseva-map"
      className={`${heightClass} w-full rounded-xl overflow-hidden border border-[#DCE8EF] bg-[#E8F4FA] relative`}
    >
      <APIProvider
        apiKey={MAPS_API_KEY}
        libraries={['marker']}
        language={lang === 'kn' ? 'kn' : 'en'}
        region="IN"
      >
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={center}
          defaultZoom={zoom}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          onClick={(ev) => {
            if (onSelectPosition && ev.detail.latLng) {
              onSelectPosition({
                lat: Number(ev.detail.latLng.lat.toFixed(6)),
                lng: Number(ev.detail.latLng.lng.toFixed(6)),
              });
            }
          }}
        >
          {routeWaypoints.length >= 2 && (
            <RoutePolyline points={routeWaypoints} strokeColor="#0284C7" />
          )}

          {interactivePin && (
            <AdvancedMarker position={interactivePin} title="Selected complaint location">
              <Pin background="#15803D" borderColor="#0F5132" glyphColor="#FFFFFF" scale={1.15} />
            </AdvancedMarker>
          )}

          {routeWaypoints.map((wp, idx) => {
            const isHighlighted =
              highlightedStop &&
              Math.abs(highlightedStop.lat - wp.lat) < 0.0002 &&
              Math.abs(highlightedStop.lng - wp.lng) < 0.0002;
            return (
              <AdvancedMarker
                key={`${wp.name}-${idx}`}
                position={{ lat: wp.lat, lng: wp.lng }}
                title={`${idx + 1}. ${lang === 'kn' ? wp.nameKn : wp.name} (${wp.scheduledTime})`}
              >
                <div
                  className={`flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold border-2 shadow-sm ${
                    isHighlighted
                      ? 'bg-[#0284C7] text-white border-white scale-110'
                      : 'bg-white text-[#0F241D] border-[#0284C7]'
                  }`}
                >
                  {idx + 1}
                </div>
              </AdvancedMarker>
            );
          })}

          {complaints.map((c) => {
            const pinColor =
              c.status === 'resolved'
                ? '#15803D'
                : c.status === 'in_progress'
                ? '#0284C7'
                : '#D97706';
            return (
              <AdvancedMarker
                key={c.id}
                position={{ lat: c.latitude, lng: c.longitude }}
                title={`${c.complaintCode} - ${c.village}`}
                onClick={() => setSelectedComplaint(c)}
              >
                <Pin background={pinColor} borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={1} />
              </AdvancedMarker>
            );
          })}

          {vehicles
            .filter((v) => v.isTrackingActive && v.currentLat !== null && v.currentLng !== null)
            .map((v) => (
              <AdvancedMarker
                key={v.id}
                position={{ lat: v.currentLat!, lng: v.currentLng! }}
                title={`${v.name} (${v.vehicleNumber})`}
                onClick={() => setSelectedVehicle(v)}
              >
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#15803D] text-white border-2 border-white shadow-md">
                  <Truck className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-semibold whitespace-nowrap">{v.vehicleNumber}</span>
                </div>
              </AdvancedMarker>
            ))}

          {selectedComplaint && (
            <InfoWindow
              position={{ lat: selectedComplaint.latitude, lng: selectedComplaint.longitude }}
              onCloseClick={() => setSelectedComplaint(null)}
              maxWidth={260}
            >
              <div className="p-1 text-[#0F241D]">
                <p className="font-mono text-xs font-semibold text-[#15803D]">
                  {selectedComplaint.complaintCode}
                </p>
                <p className="text-sm font-semibold mt-0.5">{selectedComplaint.village}</p>
                {selectedComplaint.photoUrl && (
                  <img
                    src={selectedComplaint.photoUrl}
                    alt={selectedComplaint.description}
                    referrerPolicy="no-referrer"
                    className="w-full h-24 object-cover rounded-md mt-1.5"
                  />
                )}
                <p className="text-xs text-[#475D56] mt-1.5 line-clamp-3">
                  {selectedComplaint.description}
                </p>
              </div>
            </InfoWindow>
          )}

          {selectedVehicle &&
            selectedVehicle.currentLat !== null &&
            selectedVehicle.currentLng !== null && (
              <InfoWindow
                position={{
                  lat: selectedVehicle.currentLat,
                  lng: selectedVehicle.currentLng,
                }}
                onCloseClick={() => setSelectedVehicle(null)}
                maxWidth={240}
              >
                <div className="p-1 text-[#0F241D]">
                  <p className="text-sm font-bold text-[#15803D]">{selectedVehicle.name}</p>
                  <p className="font-mono text-xs text-[#475D56]">
                    {selectedVehicle.vehicleNumber}
                  </p>
                  <p className="text-xs mt-1">
                    {lang === 'kn' ? 'ಚಾಲಕ' : 'Driver'}: {selectedVehicle.driverName}
                  </p>
                  <p className="text-xs text-[#0284C7] mt-0.5">
                    {selectedVehicle.trackingSource === 'device_gps'
                      ? lang === 'kn'
                        ? 'ನೈಜ ಸಾಧನದ GPS'
                        : 'Live Device GPS'
                      : lang === 'kn'
                      ? 'ಚಾಲಕರ GPS ಚೆಕ್-ಇನ್'
                      : 'Driver GPS Check-in'}
                  </p>
                </div>
              </InfoWindow>
            )}
        </GoogleMap>
      </APIProvider>
    </div>
  );
}

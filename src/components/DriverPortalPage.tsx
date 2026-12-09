import React, { useEffect, useRef, useState } from 'react';
import {
  MapPin,
  Navigation,
  Power,
  Radio,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import {
  ALLOWED_VEHICLE_STATUSES,
  Language,
  VehicleStatus,
} from '../utils/gramseva';
import { getTranslations } from '../i18n/translations';
import { apiRequest } from '../lib/api';
import { UserProfile, VehicleRecord } from '../types';
import { GramSevaMap } from './GramSevaMap';

interface DriverPortalPageProps {
  lang: Language;
  user: UserProfile | null;
  vehicles: VehicleRecord[];
  onOpenAuth: (role?: 'villager' | 'driver' | 'admin') => void;
  onVehicleUpdated: (vehicle: VehicleRecord) => void;
}

export function DriverPortalPage({
  lang,
  user,
  vehicles,
  onOpenAuth,
  onVehicleUpdated,
}: DriverPortalPageProps) {
  const t = getTranslations(lang);
  const watchIdRef = useRef<number | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<number>(vehicles[0]?.id ?? 0);
  const [isWatchingGps, setIsWatchingGps] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canDrive = user?.role === 'driver' || user?.role === 'admin';
  const activeVehicle =
    vehicles.find((v) => v.id === selectedVehicleId) ?? vehicles[0] ?? null;

  useEffect(() => {
    if (vehicles.length > 0 && !vehicles.some((v) => v.id === selectedVehicleId)) {
      setSelectedVehicleId(vehicles[0].id);
    }
  }, [vehicles, selectedVehicleId]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const pushLocationUpdate = async (payload: {
    isTrackingActive: boolean;
    trackingSource: 'device_gps' | 'driver_checkin' | 'none';
    latitude?: number;
    longitude?: number;
    speedKmh?: number | null;
    heading?: number | null;
    accuracyMeters?: number | null;
    status?: VehicleStatus;
  }) => {
    if (!activeVehicle) return;
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ vehicle: VehicleRecord }>(
        `/api/vehicles/${activeVehicle.id}/location`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      onVehicleUpdated(res.vehicle);
      setStatusMsg(
        payload.isTrackingActive
          ? lang === 'kn'
            ? 'ನೇರ GPS ಸ್ಥಳವನ್ನು ಗ್ರಾಮಸ್ಥರಿಗೆ ಕಳುಹಿಸಲಾಗಿದೆ.'
            : 'Live GPS location synced with villagers and Gram Panchayat.'
          : lang === 'kn'
          ? 'GPS ಹಂಚಿಕೆಯನ್ನು ನಿಲ್ಲಿಸಲಾಗಿದೆ.'
          : 'Duty ended and GPS sharing stopped.'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update GPS location.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartLiveGps = () => {
    setError(null);
    if (!navigator.geolocation) {
      setError(
        lang === 'kn'
          ? 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಹಾರ್ಡ್‌ವೇರ್ GPS ಲಭ್ಯವಿಲ್ಲ. ಕೆಳಗಿನ ನಿಲ್ದಾಣ ಚೆಕ್-ಇನ್ ಬಳಸಿ.'
          : 'Hardware GPS is unavailable in this browser. Use a manual stop check-in below.'
      );
      return;
    }

    setIsWatchingGps(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const speedKmh =
          typeof pos.coords.speed === 'number' && pos.coords.speed >= 0
            ? Number((pos.coords.speed * 3.6).toFixed(1))
            : null;
        pushLocationUpdate({
          isTrackingActive: true,
          trackingSource: 'device_gps',
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          speedKmh,
          heading: pos.coords.heading,
          accuracyMeters: pos.coords.accuracy,
        });
      },
      () => {
        setIsWatchingGps(false);
        setError(
          lang === 'kn'
            ? 'ಸಾಧನದ GPS ಸಿಗ್ನಲ್ ಪಡೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಬ್ರೌಸರ್ ಸ್ಥಳ ಅನುಮತಿ ನೀಡಿ ಅಥವಾ ನಿಲ್ದಾಣ ಚೆಕ್-ಇನ್ ಬಳಸಿ.'
            : 'Could not read hardware GPS signal. Grant location permission or use a manual stop check-in below.'
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 }
    );
  };

  const handleStopLiveGps = async () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsWatchingGps(false);
    await pushLocationUpdate({
      isTrackingActive: false,
      trackingSource: 'none',
    });
  };

  const handleStatusChange = async (newStatus: VehicleStatus) => {
    if (!activeVehicle) return;
    await pushLocationUpdate({
      isTrackingActive: activeVehicle.isTrackingActive,
      trackingSource: activeVehicle.isTrackingActive
        ? (activeVehicle.trackingSource as 'device_gps' | 'driver_checkin')
        : 'none',
      latitude: activeVehicle.currentLat ?? undefined,
      longitude: activeVehicle.currentLng ?? undefined,
      status: newStatus,
    });
  };

  const handleManualCheckpoint = async (lat: number, lng: number, status?: VehicleStatus) => {
    await pushLocationUpdate({
      isTrackingActive: true,
      trackingSource: 'driver_checkin',
      latitude: lat,
      longitude: lng,
      status: status ?? activeVehicle?.status ?? 'on_the_way',
    });
  };

  if (!canDrive) {
    return (
      <div className="max-w-xl mx-auto bg-white border border-[#DCE8EF] rounded-2xl p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center mx-auto">
          <Truck className="w-6 h-6" />
        </div>
        <h1 className="text-2xl font-bold text-[#0F241D]">{t.driverPortalTitle}</h1>
        <p className="text-sm text-[#475D56]">{t.driverPortalSubtitle}</p>
        <p className="text-xs text-[#0369A1] bg-[#F0F8FF] border border-[#BAE6FD] rounded-xl p-3">
          {t.driverHint}
        </p>
        <button
          type="button"
          onClick={() => onOpenAuth('driver')}
          className="min-h-[48px] px-6 py-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-base cursor-pointer"
        >
          {t.driverLoginBtn}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F241D]">
          {t.driverPortalTitle}
        </h1>
        <p className="text-base text-[#475D56] mt-1">{t.driverPortalSubtitle}</p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-center gap-2.5"
        >
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMsg && (
        <div
          role="status"
          className="p-4 rounded-xl bg-[#F2FBF5] border border-[#BBF7D0] text-sm font-medium text-[#15803D]"
        >
          {statusMsg}
        </div>
      )}

      {activeVehicle && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-5">
            {/* Duty & Live Device GPS Control */}
            <div className="bg-white border border-[#DCE8EF] rounded-2xl p-6 space-y-5">
              <div>
                <label
                  htmlFor="driver-vehicle-select"
                  className="block text-xs font-bold text-[#475D56] mb-1.5"
                >
                  {t.assignedVehicle}
                </label>
                <select
                  id="driver-vehicle-select"
                  value={activeVehicle.id}
                  onChange={(e) => setSelectedVehicleId(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#C6DAE4] bg-[#F6FAFB] text-sm font-semibold text-[#0F241D]"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.vehicleNumber})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 p-3.5 rounded-xl bg-[#F6FAFB] border border-[#DCE8EF]">
                <span className="text-sm font-semibold text-[#0F241D]">
                  {activeVehicle.isTrackingActive || isWatchingGps
                    ? t.gpsActiveStatus
                    : t.gpsInactiveStatus}
                </span>
                <Radio
                  className={`w-5 h-5 ${
                    activeVehicle.isTrackingActive ? 'text-[#15803D]' : 'text-[#94A3B8]'
                  }`}
                />
              </div>

              <p className="text-xs text-[#475D56] leading-relaxed">{t.gpsConsentNotice}</p>

              {activeVehicle.isTrackingActive || isWatchingGps ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStopLiveGps}
                  className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Power className="w-5 h-5" />
                  <span>{t.stopLiveGpsBtn}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStartLiveGps}
                  className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Navigation className="w-5 h-5" />
                  <span>{t.startLiveGpsBtn}</span>
                </button>
              )}

              {/* Update Collection Status */}
              <div className="pt-4 border-t border-[#EBF2F5] space-y-2.5">
                <p className="text-sm font-bold text-[#0F241D]">{t.updateStatusTitle}</p>
                <div className="grid grid-cols-2 gap-2">
                  {ALLOWED_VEHICLE_STATUSES.map((st) => {
                    const selected = activeVehicle.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={busy}
                        onClick={() => handleStatusChange(st)}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#0284C7] text-white border-[#0284C7]'
                            : 'bg-white text-[#0F241D] border-[#DCE8EF] hover:bg-[#F0F8FF]'
                        }`}
                      >
                        {t.vehicleStatuses[st]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Explicit Manual Checkpoint Check-In (never automated movement) */}
            <div className="bg-white border border-[#DCE8EF] rounded-2xl p-6 space-y-3">
              <h2 className="text-sm font-bold text-[#0F241D]">{t.manualCheckpointTitle}</h2>
              <p className="text-xs text-[#475D56] leading-relaxed">
                {t.manualCheckpointDesc}
              </p>
              <div className="space-y-2 pt-1">
                {activeVehicle.waypoints.map((wp, idx) => (
                  <div
                    key={`${wp.name}-${idx}`}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F6FAFB] border border-[#E2EDF2]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F241D] truncate">
                        {idx + 1}. {lang === 'kn' ? wp.nameKn : wp.name}
                      </p>
                      <p className="text-xs text-[#475D56] font-mono tabular-nums">
                        {wp.scheduledTime} · {wp.lat.toFixed(4)}, {wp.lng.toFixed(4)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleManualCheckpoint(
                          wp.lat,
                          wp.lng,
                          idx === activeVehicle.waypoints.length - 1 ? 'arrived' : 'nearby'
                        )
                      }
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#F0F8FF] hover:bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>{t.sendCheckpointBtn}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <GramSevaMap
              lang={lang}
              center={
                activeVehicle.currentLat !== null && activeVehicle.currentLng !== null
                  ? { lat: activeVehicle.currentLat, lng: activeVehicle.currentLng }
                  : activeVehicle.waypoints[0]
                  ? { lat: activeVehicle.waypoints[0].lat, lng: activeVehicle.waypoints[0].lng }
                  : { lat: 15.8532, lng: 74.5021 }
              }
              zoom={14}
              heightClass="h-[520px]"
              vehicles={[activeVehicle]}
              routeWaypoints={activeVehicle.waypoints}
            />
          </div>
        </div>
      )}
    </div>
  );
}

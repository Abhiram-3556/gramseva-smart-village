import React, { useMemo, useState } from 'react';
import {
  BellRing,
  CalendarClock,
  Clock,
  Navigation,
  Radio,
  Truck,
} from 'lucide-react';
import {
  calculateDistanceKm,
  estimateLiveEtaMinutes,
  Language,
  shouldNotifyApproaching,
  sortSchedulesChronologically,
} from '../utils/gramseva';
import { getTranslations } from '../i18n/translations';
import { ScheduleRecord, UserProfile, VehicleRecord } from '../types';
import { GramSevaMap } from './GramSevaMap';
import { VehicleStatusLabel } from './StatusIndicator';

interface TrackVehiclePageProps {
  lang: Language;
  vehicles: VehicleRecord[];
  schedules: ScheduleRecord[];
  loading: boolean;
  user: UserProfile | null;
  onOpenDriverPortal: () => void;
}

export function TrackVehiclePage({
  lang,
  vehicles,
  schedules,
  loading,
  user,
  onOpenDriverPortal,
}: TrackVehiclePageProps) {
  const t = getTranslations(lang);
  const [selectedVehicleId, setSelectedVehicleId] = useState<number | null>(null);
  const [selectedStopId, setSelectedStopId] = useState<number | null>(null);

  const activeVehicle = useMemo(() => {
    if (vehicles.length === 0) return null;
    if (selectedVehicleId !== null) {
      return vehicles.find((v) => v.id === selectedVehicleId) ?? vehicles[0];
    }
    // Prefer a vehicle with active live GPS if available
    return vehicles.find((v) => v.isTrackingActive) ?? vehicles[0];
  }, [vehicles, selectedVehicleId]);

  const chronologicalSchedules = useMemo(
    () => sortSchedulesChronologically(schedules),
    [schedules]
  );

  const vehicleSchedules = useMemo(() => {
    if (!activeVehicle) return chronologicalSchedules;
    const matched = chronologicalSchedules.filter((s) => s.vehicleId === activeVehicle.id);
    return matched.length > 0 ? matched : chronologicalSchedules;
  }, [activeVehicle, chronologicalSchedules]);

  const targetStop = useMemo(() => {
    if (vehicleSchedules.length === 0) return null;
    if (selectedStopId !== null) {
      return vehicleSchedules.find((s) => s.id === selectedStopId) ?? vehicleSchedules[0];
    }
    if (user?.village) {
      const byVillage = vehicleSchedules.find(
        (s) => s.village.toLowerCase() === user.village.toLowerCase()
      );
      if (byVillage) return byVillage;
    }
    return vehicleSchedules[0];
  }, [vehicleSchedules, selectedStopId, user?.village]);

  const liveMetrics = useMemo(() => {
    if (
      !activeVehicle ||
      !activeVehicle.isTrackingActive ||
      activeVehicle.currentLat === null ||
      activeVehicle.currentLng === null ||
      !targetStop
    ) {
      return null;
    }
    const distanceKm = calculateDistanceKm(
      activeVehicle.currentLat,
      activeVehicle.currentLng,
      targetStop.targetLat,
      targetStop.targetLng
    );
    const etaMinutes = estimateLiveEtaMinutes(distanceKm, activeVehicle.speedKmh);
    const approaching = shouldNotifyApproaching(
      activeVehicle.isTrackingActive,
      distanceKm,
      activeVehicle.status
    );
    return { distanceKm, etaMinutes, approaching };
  }, [activeVehicle, targetStop]);

  const mapCenter = useMemo(() => {
    if (
      activeVehicle?.isTrackingActive &&
      activeVehicle.currentLat !== null &&
      activeVehicle.currentLng !== null
    ) {
      return { lat: activeVehicle.currentLat, lng: activeVehicle.currentLng };
    }
    if (targetStop) {
      return { lat: targetStop.targetLat, lng: targetStop.targetLng };
    }
    return { lat: 15.8532, lng: 74.5021 };
  }, [activeVehicle, targetStop]);

  if (loading && vehicles.length === 0) {
    return (
      <div className="space-y-4 pb-12">
        <div className="h-12 w-72 bg-[#E8F4FA] rounded-xl animate-pulse" />
        <div className="h-[420px] bg-white border border-[#DCE8EF] rounded-2xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F241D]">
            {t.trackTitle}
          </h1>
          <p className="text-base text-[#475D56] mt-1">{t.trackSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={onOpenDriverPortal}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F0F8FF] hover:bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD] font-semibold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Navigation className="w-4 h-4 shrink-0" />
          <span>{t.navDriver}</span>
        </button>
      </div>

      {/* Explicit Transparency Notice: Live GPS vs Scheduled Estimate */}
      <div className="bg-white border border-[#DCE8EF] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <p className="text-sm text-[#475D56] leading-relaxed">{t.liveDataExplainer}</p>
        {activeVehicle && (
          <div className="shrink-0">
            {activeVehicle.isTrackingActive ? (
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#15803D] whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-full bg-[#15803D]" aria-hidden="true" />
                {t.liveGpsActiveLabel}
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#475D56] whitespace-nowrap">
                <CalendarClock className="w-4 h-4 text-[#0284C7]" />
                {t.scheduledOnlyLabel}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Approaching Alert Banner (only when real live GPS is approaching or arrived) */}
      {liveMetrics?.approaching && (
        <div
          role="status"
          data-testid="approaching-banner"
          className="p-4 rounded-xl bg-[#DCFCE7] border border-[#86EFAC] text-[#14532D] flex items-center gap-3"
        >
          <BellRing className="w-5 h-5 text-[#15803D] shrink-0" />
          <p className="text-sm font-bold">{t.vehicleApproachingBanner}</p>
        </div>
      )}

      {vehicles.length === 0 ? (
        <div className="bg-white border border-[#DCE8EF] rounded-2xl p-8 text-center">
          <p className="text-base font-semibold text-[#0F241D]">{t.noVehiclesFound}</p>
        </div>
      ) : (
        <>
          {/* Vehicle Selector & Village Stop Selector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Map & Telemetry Left Column */}
            <div className="lg:col-span-8 space-y-4">
              {vehicles.length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  {vehicles.map((v) => {
                    const selected = activeVehicle?.id === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          setSelectedVehicleId(v.id);
                          setSelectedStopId(null);
                        }}
                        className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                          selected
                            ? 'bg-[#15803D] text-white border-[#15803D]'
                            : 'bg-white text-[#0F241D] border-[#DCE8EF] hover:bg-[#F0F8FF]'
                        }`}
                      >
                        <Truck className="w-4 h-4 shrink-0" />
                        <span>{v.name}</span>
                        <span className="font-mono text-xs opacity-85">{v.vehicleNumber}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <GramSevaMap
                lang={lang}
                center={mapCenter}
                zoom={14}
                heightClass="h-[420px]"
                vehicles={activeVehicle ? [activeVehicle] : []}
                routeWaypoints={activeVehicle?.waypoints ?? []}
                highlightedStop={
                  targetStop
                    ? { lat: targetStop.targetLat, lng: targetStop.targetLng }
                    : null
                }
              />
            </div>

            {/* Side Telemetry Card: Strictly Separates Live GPS vs Scheduled Estimate */}
            <div className="lg:col-span-4 space-y-4">
              {activeVehicle && (
                <div className="bg-white border border-[#DCE8EF] rounded-2xl p-5 space-y-5">
                  <div>
                    <p className="font-mono text-xs font-semibold text-[#0369A1]">
                      {activeVehicle.vehicleNumber}
                    </p>
                    <h2 className="text-xl font-bold text-[#0F241D] mt-0.5">
                      {activeVehicle.name}
                    </h2>
                    <p className="text-sm text-[#475D56] mt-0.5">{activeVehicle.routeName}</p>
                  </div>

                  {/* Select Village Stop */}
                  <div>
                    <label
                      htmlFor="track-stop-select"
                      className="block text-xs font-bold text-[#475D56] mb-1.5"
                    >
                      {t.selectYourVillage}
                    </label>
                    <select
                      id="track-stop-select"
                      value={targetStop?.id ?? ''}
                      onChange={(e) => setSelectedStopId(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#C6DAE4] bg-[#F6FAFB] text-sm text-[#0F241D] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                    >
                      {vehicleSchedules.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.village} — {lang === 'kn' ? s.areaNameKn : s.areaName} ({s.scheduledTime})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Scheduled Arrival vs Live GPS ETA Comparison */}
                  <div className="space-y-3 pt-2 border-t border-[#EBF2F5]">
                    {/* Scheduled Estimate Block */}
                    <div className="p-3.5 rounded-xl bg-[#F0F8FF] border border-[#BAE6FD]">
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#0369A1]">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          {t.scheduledWindowLabel}
                        </span>
                        <span>{targetStop?.daysOfWeek || 'Mon - Sat'}</span>
                      </div>
                      <p className="text-xl font-bold font-mono tabular-nums text-[#0F241D] mt-1">
                        {targetStop?.scheduledTime || '07:30 AM'}
                      </p>
                    </div>

                    {/* Live GPS Telemetry Block */}
                    <div
                      className={`p-3.5 rounded-xl border ${
                        activeVehicle.isTrackingActive
                          ? 'bg-[#F2FBF5] border-[#86EFAC]'
                          : 'bg-[#F8FAFC] border-[#DCE8EF]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                        <span
                          className={`inline-flex items-center gap-1.5 ${
                            activeVehicle.isTrackingActive ? 'text-[#15803D]' : 'text-[#5B756D]'
                          }`}
                        >
                          <Radio className="w-3.5 h-3.5" />
                          {t.liveEtaLabel}
                        </span>
                        <span className="text-[11px] text-[#475D56]">
                          {activeVehicle.isTrackingActive
                            ? activeVehicle.trackingSource === 'device_gps'
                              ? t.gpsSourceDevice
                              : t.gpsSourceCheckin
                            : t.gpsSourceOffline}
                        </span>
                      </div>

                      {liveMetrics ? (
                        <div className="mt-1.5 flex items-baseline justify-between gap-2">
                          <p
                            data-testid="live-eta-value"
                            className="text-xl font-bold font-mono tabular-nums text-[#15803D]"
                          >
                            {liveMetrics.etaMinutes === 0
                              ? t.arrivedNow
                              : `${liveMetrics.etaMinutes} ${t.minutesAway}`}
                          </p>
                          <span className="text-xs font-mono tabular-nums text-[#475D56]">
                            {liveMetrics.distanceKm.toFixed(2)} {t.kmUnit}
                          </span>
                        </div>
                      ) : (
                        <p className="text-sm text-[#475D56] mt-1">
                          {lang === 'kn'
                            ? 'ಚಾಲಕರು GPS ಪ್ರಾರಂಭಿಸಿದಾಗ ನೇರ ಅಂದಾಜು ಕಾಣಿಸುತ್ತದೆ.'
                            : 'Live ETA appears once the driver starts GPS duty.'}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Vehicle Metadata */}
                  <dl className="space-y-2.5 text-sm pt-2 border-t border-[#EBF2F5]">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#475D56]">{t.vehicleStatusLabel}</dt>
                      <dd>
                        <VehicleStatusLabel status={activeVehicle.status} lang={lang} />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#475D56]">{t.driverLabel}</dt>
                      <dd className="font-semibold text-[#0F241D]">{activeVehicle.driverName}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[#475D56]">{t.lastGpsPingLabel}</dt>
                      <dd className="font-mono text-xs tabular-nums text-[#0F241D]">
                        {activeVehicle.lastGpsUpdateAt
                          ? new Date(activeVehicle.lastGpsUpdateAt).toLocaleTimeString(
                              lang === 'kn' ? 'kn-IN' : 'en-IN',
                              { hour: '2-digit', minute: '2-digit', second: '2-digit' }
                            )
                          : '—'}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}
            </div>
          </div>

          {/* Today's Garbage Collection Schedule Table */}
          <section className="bg-white border border-[#DCE8EF] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EBF2F5] flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#0F241D]">{t.todaysScheduleTitle}</h2>
              <span className="text-xs font-mono tabular-nums text-[#475D56]">
                {schedules.length} {lang === 'kn' ? 'ನಿಲ್ದಾಣಗಳು' : 'stops'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F6FAFB] border-b border-[#DCE8EF] text-xs font-semibold text-[#475D56]">
                    <th className="py-3 px-5">{t.scheduledTimeLabel}</th>
                    <th className="py-3 px-5">{t.villageLabel}</th>
                    <th className="py-3 px-5">
                      {lang === 'kn' ? 'ಸಂಗ್ರಹಣಾ ಪ್ರದೇಶ' : 'Collection Area'}
                    </th>
                    <th className="py-3 px-5">{t.daysLabel}</th>
                    <th className="py-3 px-5">{t.assignedVehicle}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EBF2F5] text-sm">
                  {chronologicalSchedules.map((stop) => {
                    const v = vehicles.find((item) => item.id === stop.vehicleId);
                    return (
                      <tr key={stop.id} className="hover:bg-[#F6FAFB]">
                        <td className="py-3.5 px-5 font-mono font-semibold tabular-nums text-[#0369A1] whitespace-nowrap">
                          {stop.scheduledTime}
                        </td>
                        <td className="py-3.5 px-5 font-semibold text-[#0F241D] whitespace-nowrap">
                          {stop.village}
                        </td>
                        <td className="py-3.5 px-5 text-[#475D56]">
                          {lang === 'kn' ? stop.areaNameKn : stop.areaName}
                        </td>
                        <td className="py-3.5 px-5 text-[#475D56] whitespace-nowrap">
                          {stop.daysOfWeek}
                        </td>
                        <td className="py-3.5 px-5 font-mono text-xs text-[#0F241D] whitespace-nowrap">
                          {v ? `${v.name} (${v.vehicleNumber})` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

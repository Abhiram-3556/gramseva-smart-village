import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Map as MapIcon,
  MapPin,
  Plus,
  Radio,
  ShieldCheck,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  ALLOWED_COMPLAINT_STATUSES,
  ComplaintStatus,
  KARNATAKA_VILLAGES,
  Language,
  summarizeComplaintStats,
} from '../utils/gramseva';
import { getTranslations } from '../i18n/translations';
import { apiRequest } from '../lib/api';
import {
  ComplaintRecord,
  ScheduleRecord,
  UserProfile,
  VehicleRecord,
} from '../types';
import {
  CategoryIcon,
  ComplaintStatusLabel,
  ResilientPhoto,
  VehicleStatusLabel,
} from './StatusIndicator';
import { GramSevaMap } from './GramSevaMap';

interface AdminDashboardPageProps {
  lang: Language;
  user: UserProfile | null;
  complaints: ComplaintRecord[];
  vehicles: VehicleRecord[];
  schedules: ScheduleRecord[];
  onOpenAuth: (role?: 'villager' | 'driver' | 'admin') => void;
  onComplaintUpdated: (complaint: ComplaintRecord) => void;
  onComplaintDeleted: (deletedId: number) => void;
  onRefreshAll: () => Promise<void>;
}

type AdminTab = 'complaints' | 'map' | 'vehicles' | 'drivers';

export function AdminDashboardPage({
  lang,
  user,
  complaints,
  vehicles,
  schedules,
  onOpenAuth,
  onComplaintUpdated,
  onComplaintDeleted,
  onRefreshAll,
}: AdminDashboardPageProps) {
  const t = getTranslations(lang);
  const [tab, setTab] = useState<AdminTab>('complaints');
  const [statusFilter, setStatusFilter] = useState<'all' | ComplaintStatus>('all');
  const [editing, setEditing] = useState<ComplaintRecord | null>(null);
  const [editStatus, setEditStatus] = useState<ComplaintStatus>('in_progress');
  const [editWorker, setEditWorker] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add Vehicle form
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [vehicleName, setVehicleName] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverMobile, setDriverMobile] = useState('');
  const [driverPin, setDriverPin] = useState('4321');
  const [routeName, setRouteName] = useState('');

  // Add Schedule form
  const [schedVehicleId, setSchedVehicleId] = useState<number>(vehicles[0]?.id ?? 1);
  const [schedVillage, setSchedVillage] = useState<string>(KARNATAKA_VILLAGES[0].name);
  const [schedAreaEn, setSchedAreaEn] = useState('');
  const [schedAreaKn, setSchedAreaKn] = useState('');
  const [schedTime, setSchedTime] = useState('08:15 AM');
  const [schedDays, setSchedDays] = useState('Mon - Sat');

  const stats = useMemo(() => summarizeComplaintStats(complaints), [complaints]);

  const filteredComplaints = useMemo(() => {
    if (statusFilter === 'all') return complaints;
    return complaints.filter((c) => c.status === statusFilter);
  }, [complaints, statusFilter]);

  if (user?.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto bg-white border border-[#DCE8EF] rounded-2xl p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center mx-auto">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h1 className="text-2xl font-bold text-[#0F241D]">{t.adminTitle}</h1>
        <p className="text-sm text-[#475D56]">{t.adminSubtitle}</p>
        <button
          type="button"
          onClick={() => onOpenAuth('admin')}
          className="min-h-[48px] px-6 py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-base cursor-pointer"
        >
          {t.adminLoginBtn}
        </button>
      </div>
    );
  }

  const openManageModal = (c: ComplaintRecord) => {
    setEditing(c);
    setEditStatus(c.status);
    setEditWorker(c.assignedWorker || '');
    setEditNotes(c.resolutionNotes || '');
    setError(null);
  };

  const handleSaveComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      const res = await apiRequest<{ complaint: ComplaintRecord }>(
        `/api/complaints/${editing.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: editStatus,
            assignedWorker: editWorker.trim() || null,
            resolutionNotes: editNotes.trim() || null,
          }),
        }
      );
      onComplaintUpdated(res.complaint);
      setEditing(null);
      setFeedback(
        lang === 'kn'
          ? `ದೂರು ${res.complaint.complaintCode} ನವೀಕರಿಸಲಾಗಿದೆ ಮತ್ತು ಗ್ರಾಮಸ್ಥರಿಗೆ ಸೂಚನೆ ಕಳುಹಿಸಲಾಗಿದೆ.`
          : `Complaint ${res.complaint.complaintCode} updated and villager notified.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update complaint.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteComplaint = async (c: ComplaintRecord) => {
    setDeletingId(c.id);
    setError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/complaints/${c.id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      onComplaintDeleted(c.id);
      setFeedback(
        lang === 'kn'
          ? `ದೂರು ${c.complaintCode} ಅಳಿಸಲಾಗಿದೆ.`
          : `Complaint ${c.complaintCode} deleted.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t.deleteReportError);
    } finally {
      setDeletingId(null);
    }
  };

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await apiRequest('/api/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          vehicleNumber,
          name: vehicleName,
          driverName,
          driverMobile,
          driverPin,
          routeName,
        }),
      });
      setVehicleNumber('');
      setVehicleName('');
      setDriverName('');
      setDriverMobile('');
      setRouteName('');
      await onRefreshAll();
      setFeedback(
        lang === 'kn' ? 'ಹೊಸ ಕಸದ ವಾಹನ ಯಶಸ್ವಿಯಾಗಿ ಸೇರಿಸಲಾಗಿದೆ.' : 'Garbage vehicle registered successfully.'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to register vehicle.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    const villageObj =
      KARNATAKA_VILLAGES.find((v) => v.name === schedVillage) ?? KARNATAKA_VILLAGES[0];
    try {
      await apiRequest('/api/schedules', {
        method: 'POST',
        body: JSON.stringify({
          vehicleId: schedVehicleId || vehicles[0]?.id,
          village: schedVillage,
          areaName: schedAreaEn,
          areaNameKn: schedAreaKn || schedAreaEn,
          scheduledTime: schedTime,
          daysOfWeek: schedDays,
          stopOrder: schedules.length + 1,
          targetLat: villageObj.lat,
          targetLng: villageObj.lng,
        }),
      });
      setSchedAreaEn('');
      setSchedAreaKn('');
      await onRefreshAll();
      setFeedback(
        lang === 'kn' ? 'ಹೊಸ ಕಸ ಸಂಗ್ರಹಣಾ ವೇಳಾಪಟ್ಟಿ ಸೇರಿಸಲಾಗಿದೆ.' : 'Collection schedule stop added.'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add schedule.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F241D]">
          {t.adminTitle}
        </h1>
        <p className="text-base text-[#475D56] mt-1">{t.adminSubtitle}</p>
      </div>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE8EF] rounded-xl p-5">
          <p className="text-sm font-medium text-[#475D56]">{t.statTotalComplaints}</p>
          <p
            data-testid="admin-kpi-total"
            className="text-3xl font-bold font-mono tabular-nums text-[#0F241D] mt-1.5"
          >
            {stats.total}
          </p>
        </div>
        <div className="bg-white border border-[#DCE8EF] rounded-xl p-5">
          <p className="text-sm font-medium text-[#475D56]">{t.statPending}</p>
          <p
            data-testid="admin-kpi-pending"
            className="text-3xl font-bold font-mono tabular-nums text-[#B45309] mt-1.5"
          >
            {stats.pending}
          </p>
        </div>
        <div className="bg-white border border-[#DCE8EF] rounded-xl p-5">
          <p className="text-sm font-medium text-[#475D56]">{t.statInProgress}</p>
          <p
            data-testid="admin-kpi-progress"
            className="text-3xl font-bold font-mono tabular-nums text-[#0369A1] mt-1.5"
          >
            {stats.inProgress}
          </p>
        </div>
        <div className="bg-white border border-[#DCE8EF] rounded-xl p-5">
          <p className="text-sm font-medium text-[#475D56]">{t.statResolved}</p>
          <p
            data-testid="admin-kpi-resolved"
            className="text-3xl font-bold font-mono tabular-nums text-[#15803D] mt-1.5"
          >
            {stats.resolved}
          </p>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className="p-4 rounded-xl bg-[#F2FBF5] border border-[#BBF7D0] text-sm font-semibold text-[#15803D] flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {/* Admin Sub-Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="flex items-center gap-1.5 p-1 bg-white border border-[#DCE8EF] rounded-xl overflow-x-auto"
      >
        {(
          [
            { id: 'complaints', label: t.adminTabComplaints, Icon: ClipboardList },
            { id: 'map', label: t.adminTabMap, Icon: MapIcon },
            { id: 'vehicles', label: t.adminTabVehicles, Icon: Truck },
            { id: 'drivers', label: t.adminTabLiveDrivers, Icon: Radio },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setTab(id)}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#15803D] text-white'
                  : 'text-[#475D56] hover:text-[#0F241D] hover:bg-[#F6FAFB]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: COMPLAINTS MANAGEMENT */}
      {tab === 'complaints' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'pending', 'in_progress', 'resolved'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-[#0F241D] text-white border-[#0F241D]'
                    : 'bg-white text-[#475D56] border-[#DCE8EF] hover:bg-[#F0F8FF]'
                }`}
              >
                {st === 'all' ? t.filterAll : t.complaintStatuses[st]}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {filteredComplaints.map((c) => (
              <article
                key={c.id}
                className="bg-white border border-[#DCE8EF] rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center"
              >
                <div className="md:col-span-3 rounded-lg overflow-hidden border border-[#EBF2F5]">
                  <ResilientPhoto
                    src={c.photoUrl}
                    alt={`${c.complaintCode} photo`}
                    className="w-full h-36 object-cover"
                  />
                </div>

                <div className="md:col-span-6 space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#475D56]">
                    <span className="font-mono font-bold text-[#0F241D] tabular-nums">
                      {c.complaintCode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#0F241D]">{c.village}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {c.reporterName} ({c.reporterMobile})
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <CategoryIcon category={c.category} className="w-4 h-4 text-[#15803D]" />
                    <h2 className="text-base font-bold text-[#0F241D]">
                      {t.categories[c.category]}
                    </h2>
                  </div>

                  <p className="text-sm text-[#475D56] leading-relaxed">{c.description}</p>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#5B756D]">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <MapPin className="w-3.5 h-3.5 text-[#0284C7]" />
                      {c.latitude.toFixed(5)}, {c.longitude.toFixed(5)}
                    </span>
                    <span>
                      {t.assignedWorker}:{' '}
                      <strong className="text-[#0F241D]">
                        {c.assignedWorker || t.unassigned}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="md:col-span-3 flex flex-col items-start md:items-end justify-between gap-3">
                  <ComplaintStatusLabel status={c.status} lang={lang} />
                  <div className="flex flex-wrap items-center gap-2 md:justify-end">
                    <button
                      type="button"
                      onClick={() => openManageModal(c)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
                    >
                      {t.updateComplaintModalTitle}
                    </button>

                    {confirmDeleteId === c.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deletingId === c.id}
                          onClick={() => handleDeleteComplaint(c)}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                        >
                          {deletingId === c.id ? t.deletingReport : t.confirmDeleteBtn}
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === c.id}
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DCE8EF] bg-white text-[#475D56] text-xs font-semibold cursor-pointer"
                        >
                          {t.cancelBtn}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(c.id)}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4 shrink-0" />
                        <span>{t.deleteReportBtn}</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: COMPLAINTS MAP */}
      {tab === 'map' && (
        <div className="bg-white border border-[#DCE8EF] rounded-2xl p-5 space-y-3">
          <p className="text-sm text-[#475D56]">
            {lang === 'kn'
              ? 'ಫೋಟೋ ಮತ್ತು ದೂರಿನ ವಿವರ ನೋಡಲು ನಕ್ಷೆಯ ಯಾವುದೇ ಪಿನ್ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ.'
              : 'Click any complaint marker on the map to inspect the citizen photo, village, and description.'}
          </p>
          <GramSevaMap
            lang={lang}
            center={
              complaints[0]
                ? { lat: complaints[0].latitude, lng: complaints[0].longitude }
                : { lat: 15.8532, lng: 74.5021 }
            }
            zoom={13}
            heightClass="h-[520px]"
            complaints={complaints}
          />
        </div>
      )}

      {/* TAB 3: VEHICLES & SCHEDULES */}
      {tab === 'vehicles' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleAddVehicle}
            className="bg-white border border-[#DCE8EF] rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-[#0F241D] flex items-center gap-2">
              <Plus className="w-5 h-5 text-[#15803D]" />
              {t.addVehicleTitle}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#475D56] mb-1">
                  {t.vehicleNumberLabel}
                </label>
                <input
                  type="text"
                  required
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                  placeholder="KA-22-G-2055"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#C6DAE4] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#475D56] mb-1">
                  {t.vehicleNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={vehicleName}
                  onChange={(e) => setVehicleName(e.target.value)}
                  placeholder="Swachhata Vahini 03"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#C6DAE4] text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#475D56] mb-1">
                  {t.driverNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="Shivakumar"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#C6DAE4] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#475D56] mb-1">
                  {t.driverMobileLabel}
                </label>
                <input
                  type="tel"
                  required
                  value={driverMobile}
                  onChange={(e) => setDriverMobile(e.target.value)}
                  placeholder="9845077112"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#C6DAE4] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#475D56] mb-1">
                  {t.driverPinLabel}
                </label>
                <input
                  type="text"
                  required
                  value={driverPin}
                  onChange={(e) => setDriverPin(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#C6DAE4] text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#475D56] mb-1">
                {t.routeNameLabel}
              </label>
              <input
                type="text"
                required
                value={routeName}
                onChange={(e) => setRouteName(e.target.value)}
                placeholder="East Grama – Tank Road Route"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#C6DAE4] text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-sm cursor-pointer"
            >
              {t.addVehicleBtn}
            </button>
          </form>

          <form
            onSubmit={handleAddSchedule}
            className="bg-white border border-[#DCE8EF] rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-[#0F241D] flex items-center gap-2">
              <Plus className="w-5 h-5 text-[#0284C7]" />
              {t.addScheduleTitle}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#475D56] mb-1">
                  {t.assignedVehicle}
                </label>
                <select
                  value={schedVehicleId}
                  onChange={(e) => setSchedVehicleId(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#C6DAE4] text-sm"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.vehicleNumber})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#475D56] mb-1">
                  {t.villageLabel}
                </label>
                <input
                  type="text"
                  required
                  list="gramseva-villages-admin"
                  value={schedVillage}
                  onChange={(e) => setSchedVillage(e.target.value)}
                  placeholder={t.villagePlaceholder}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#C6DAE4] text-sm"
                />
                <datalist id="gramseva-villages-admin">
                  {KARNATAKA_VILLAGES.map((v) => (
                    <option key={v.name} value={v.name} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#475D56] mb-1">
                  {t.areaNameEnLabel}
                </label>
                <input
                  type="text"
                  required
                  value={schedAreaEn}
                  onChange={(e) => setSchedAreaEn(e.target.value)}
                  placeholder="Ward 3 Anganwadi Circle"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#C6DAE4] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#475D56] mb-1">
                  {t.areaNameKnLabel}
                </label>
                <input
                  type="text"
                  value={schedAreaKn}
                  onChange={(e) => setSchedAreaKn(e.target.value)}
                  placeholder="ವಾರ್ಡ್ 3 ಅಂಗನವಾಡಿ ವೃತ್ತ"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#C6DAE4] text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#475D56] mb-1">
                  {t.scheduledTimeLabel}
                </label>
                <input
                  type="text"
                  required
                  value={schedTime}
                  onChange={(e) => setSchedTime(e.target.value)}
                  placeholder="08:15 AM"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#C6DAE4] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#475D56] mb-1">
                  {t.daysLabel}
                </label>
                <input
                  type="text"
                  required
                  value={schedDays}
                  onChange={(e) => setSchedDays(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#C6DAE4] text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-sm cursor-pointer"
            >
              {t.addScheduleBtn}
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: LIVE DRIVER TRACKING */}
      {tab === 'drivers' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {vehicles.map((v) => (
              <div
                key={v.id}
                className="bg-white border border-[#DCE8EF] rounded-xl p-5 flex items-center justify-between gap-4"
              >
                <div>
                  <p className="font-mono text-xs font-semibold text-[#0369A1]">
                    {v.vehicleNumber}
                  </p>
                  <p className="text-base font-bold text-[#0F241D]">{v.name}</p>
                  <p className="text-xs text-[#475D56]">
                    {v.driverName} · {v.driverMobile}
                  </p>
                </div>
                <div className="text-right space-y-1">
                  <VehicleStatusLabel status={v.status} lang={lang} />
                  <p
                    className={`text-xs font-semibold ${
                      v.isTrackingActive ? 'text-[#15803D]' : 'text-[#5B756D]'
                    }`}
                  >
                    {v.isTrackingActive ? t.liveGpsActiveLabel : t.gpsSourceOffline}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <GramSevaMap
            lang={lang}
            center={{ lat: 15.8532, lng: 74.5021 }}
            zoom={13}
            heightClass="h-[460px]"
            vehicles={vehicles}
            routeWaypoints={vehicles[0]?.waypoints ?? []}
          />
        </div>
      )}

      {/* Manage Complaint Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="manage-complaint-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="bg-white border border-[#DCE8EF] rounded-2xl w-full max-w-lg p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-bold text-[#15803D]">
                  {editing.complaintCode}
                </p>
                <h2 id="manage-complaint-title" className="text-xl font-bold text-[#0F241D]">
                  {t.updateComplaintModalTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close complaint manager"
                className="min-w-[44px] min-h-[44px] rounded-lg hover:bg-[#F0F8FF] flex items-center justify-center text-[#475D56] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveComplaint} className="space-y-4">
              <div>
                <label
                  htmlFor="edit-complaint-status"
                  className="block text-sm font-bold text-[#0F241D] mb-1.5"
                >
                  {t.statusLabel}
                </label>
                <select
                  id="edit-complaint-status"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as ComplaintStatus)}
                  className="w-full min-h-[46px] px-4 rounded-xl border border-[#C6DAE4] bg-white text-sm font-semibold text-[#0F241D]"
                >
                  {ALLOWED_COMPLAINT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {t.complaintStatuses[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="edit-complaint-worker"
                  className="block text-sm font-bold text-[#0F241D] mb-1.5"
                >
                  {t.workerNameLabel}
                </label>
                <input
                  id="edit-complaint-worker"
                  type="text"
                  value={editWorker}
                  onChange={(e) => setEditWorker(e.target.value)}
                  placeholder={t.workerNamePlaceholder}
                  className="w-full min-h-[46px] px-4 rounded-xl border border-[#C6DAE4] bg-white text-sm text-[#0F241D]"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-complaint-notes"
                  className="block text-sm font-bold text-[#0F241D] mb-1.5"
                >
                  {t.resolutionNotesLabel}
                </label>
                <textarea
                  id="edit-complaint-notes"
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder={t.resolutionNotesPlaceholder}
                  className="w-full p-3.5 rounded-xl border border-[#C6DAE4] bg-white text-sm text-[#0F241D]"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-base cursor-pointer"
              >
                {saving ? '...' : t.saveUpdateBtn}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

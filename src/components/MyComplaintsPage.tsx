import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, MapPin, Plus, Search, Trash2, UserCheck } from 'lucide-react';
import { canDeleteComplaint, ComplaintStatus, Language } from '../utils/gramseva';
import { getTranslations } from '../i18n/translations';
import { apiRequest } from '../lib/api';
import { ComplaintRecord, UserProfile } from '../types';
import {
  CategoryIcon,
  ComplaintStatusLabel,
  ResilientPhoto,
} from './StatusIndicator';
import { GramSevaMap } from './GramSevaMap';

interface MyComplaintsPageProps {
  lang: Language;
  user: UserProfile | null;
  complaints: ComplaintRecord[];
  loading: boolean;
  onReportNew: () => void;
  onOpenAuth: (role?: 'villager' | 'driver' | 'admin') => void;
  onComplaintDeleted: (deletedId: number) => void;
}

export function MyComplaintsPage({
  lang,
  user,
  complaints,
  loading,
  onReportNew,
  onOpenAuth,
  onComplaintDeleted,
}: MyComplaintsPageProps) {
  const t = getTranslations(lang);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ComplaintStatus>('all');
  const [scope, setScope] = useState<'all' | 'mine'>(user?.role === 'villager' ? 'mine' : 'all');
  const [mapComplaint, setMapComplaint] = useState<ComplaintRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role === 'villager') {
      setScope('mine');
    }
  }, [user?.id, user?.role]);

  const handleDeleteComplaint = async (complaintId: number) => {
    setDeleteError(null);
    setDeletingId(complaintId);
    try {
      await apiRequest(`/api/complaints/${complaintId}`, { method: 'DELETE' });
      if (mapComplaint?.id === complaintId) {
        setMapComplaint(null);
      }
      setConfirmDeleteId(null);
      onComplaintDeleted(complaintId);
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : t.deleteReportError);
    } finally {
      setDeletingId(null);
    }
  };

  const filtered = useMemo(() => {
    return complaints.filter((c) => {
      if (scope === 'mine' && user && c.userId !== user.id) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const match =
          c.complaintCode.toLowerCase().includes(q) ||
          c.village.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          (c.locationLabel?.toLowerCase().includes(q) ?? false);
        if (!match) return false;
      }
      return true;
    });
  }, [complaints, scope, user, statusFilter, search]);

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F241D]">
            {t.myComplaintsTitle}
          </h1>
          <p className="text-base text-[#475D56] mt-1">{t.myComplaintsSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={onReportNew}
          className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{t.navReport}</span>
        </button>
      </div>

      {/* Controls Bar */}
      <div className="bg-white border border-[#DCE8EF] rounded-xl p-4 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#5B756D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchComplaintsPlaceholder}
            aria-label={t.searchComplaintsPlaceholder}
            className="w-full min-h-[44px] pl-10 pr-4 rounded-lg border border-[#C6DAE4] bg-[#F6FAFB] text-sm text-[#0F241D] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user && (
            <div className="flex items-center gap-1 p-1 bg-[#F0F8FF] border border-[#DCE8EF] rounded-lg">
              <button
                type="button"
                onClick={() => setScope('mine')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  scope === 'mine'
                    ? 'bg-white text-[#0F241D] shadow-sm'
                    : 'text-[#475D56] hover:text-[#0F241D]'
                }`}
              >
                {lang === 'kn' ? 'ನನ್ನ ದೂರುಗಳು' : 'My Reports'}
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  scope === 'all'
                    ? 'bg-white text-[#0F241D] shadow-sm'
                    : 'text-[#475D56] hover:text-[#0F241D]'
                }`}
              >
                {lang === 'kn' ? 'ಗ್ರಾಮದ ಎಲ್ಲಾ ದೂರುಗಳು' : 'All Village Reports'}
              </button>
            </div>
          )}

          <div className="flex items-center gap-1 p-1 bg-[#F0F8FF] border border-[#DCE8EF] rounded-lg overflow-x-auto">
            {(['all', 'pending', 'in_progress', 'resolved'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#15803D] text-white'
                    : 'text-[#475D56] hover:text-[#0F241D]'
                }`}
              >
                {st === 'all' ? t.filterAll : t.complaintStatuses[st]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!user && (
        <div className="p-4 rounded-xl bg-[#F0F8FF] border border-[#BAE6FD] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#0F241D]">
            {lang === 'kn'
              ? 'ನಿಮ್ಮ ದೂರುಗಳನ್ನು ನೋಡಲು, ನೀವು ಸಲ್ಲಿಸಿದ ದೂರುಗಳನ್ನು ಅಳಿಸಲು ಮತ್ತು ಸೂಚನೆಗಳನ್ನು ಪಡೆಯಲು ನಿಮ್ಮ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯೊಂದಿಗೆ ಲಾಗಿನ್ ಆಗಿ.'
              : 'Sign in with your villager mobile number to view and delete reports you submitted and receive instant status alerts.'}
          </p>
          <button
            type="button"
            onClick={() => onOpenAuth('villager')}
            className="min-h-[42px] px-4 py-2 rounded-lg bg-[#15803D] text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            {t.signIn}
          </button>
        </div>
      )}

      {deleteError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
        >
          {deleteError}
        </div>
      )}

      {/* Selected Complaint Map Drawer */}
      {mapComplaint && (
        <div className="bg-white border border-[#DCE8EF] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-mono text-xs font-bold text-[#15803D] tabular-nums">
                {mapComplaint.complaintCode}
              </p>
              <p className="text-sm font-bold text-[#0F241D]">
                {mapComplaint.village}
                {mapComplaint.locationLabel ? ` · ${mapComplaint.locationLabel}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMapComplaint(null)}
              className="px-3 py-1.5 rounded-lg border border-[#DCE8EF] text-xs font-semibold text-[#475D56] hover:text-[#0F241D] cursor-pointer"
            >
              {lang === 'kn' ? 'ಮುಚ್ಚಿ' : 'Close Map'}
            </button>
          </div>
          <GramSevaMap
            lang={lang}
            center={{ lat: mapComplaint.latitude, lng: mapComplaint.longitude }}
            zoom={16}
            heightClass="h-[280px]"
            complaints={[mapComplaint]}
          />
        </div>
      )}

      {/* Complaints List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="bg-white border border-[#DCE8EF] rounded-xl p-5 h-56 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#DCE8EF] rounded-2xl p-10 text-center space-y-4">
          <p className="text-base font-semibold text-[#0F241D]">{t.noComplaintsYet}</p>
          <button
            type="button"
            onClick={onReportNew}
            className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-sm cursor-pointer"
          >
            {t.reportFirstComplaint}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="bg-white border border-[#DCE8EF] rounded-xl overflow-hidden flex flex-col"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 flex-1">
                <div className="sm:col-span-5 bg-[#EBF5FA]">
                  <ResilientPhoto
                    src={item.photoUrl}
                    alt={`${item.complaintCode} ${item.village}`}
                    className="w-full h-48 sm:h-full object-cover"
                  />
                </div>
                <div className="sm:col-span-7 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#0F241D] tabular-nums">
                        {item.complaintCode}
                      </span>
                      <ComplaintStatusLabel status={item.status} lang={lang} />
                    </div>

                    <div className="flex items-center gap-2 text-[#0F241D]">
                      <CategoryIcon
                        category={item.category}
                        className="w-4 h-4 text-[#15803D] shrink-0"
                      />
                      <h2 className="text-base font-bold">
                        {t.categories[item.category]}
                      </h2>
                    </div>

                    <p className="text-sm text-[#475D56] leading-relaxed">
                      {item.description}
                    </p>

                    <div className="text-xs text-[#475D56] space-y-1 pt-1">
                      <p className="inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                        <span>
                          {item.village}
                          {item.locationLabel ? ` · ${item.locationLabel}` : ''}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5 tabular-nums">
                        <Calendar className="w-3.5 h-3.5 text-[#5B756D] shrink-0" />
                        <span>
                          {t.submittedOn}:{' '}
                          {new Date(item.createdAt).toLocaleDateString(
                            lang === 'kn' ? 'kn-IN' : 'en-IN',
                            { day: 'numeric', month: 'short', year: 'numeric' }
                          )}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                        <span>
                          {t.assignedWorker}:{' '}
                          <strong className="font-semibold text-[#0F241D]">
                            {item.assignedWorker || t.unassigned}
                          </strong>
                        </span>
                      </p>
                    </div>

                    {item.resolutionNotes && (
                      <div className="mt-2 p-3 rounded-lg bg-[#F2FBF5] border border-[#BBF7D0]">
                        <p className="text-xs font-bold text-[#15803D]">
                          {t.resolutionDetails}
                        </p>
                        <p className="text-xs text-[#234739] mt-0.5 leading-relaxed">
                          {item.resolutionNotes}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#EBF2F5] flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-[#5B756D] tabular-nums">
                      {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setMapComplaint(item)}
                        className="text-xs font-semibold text-[#0369A1] hover:text-[#0284C7] whitespace-nowrap cursor-pointer"
                      >
                        {t.viewOnMap}
                      </button>

                      {canDeleteComplaint(user, item) &&
                        (confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => handleDeleteComplaint(item.id)}
                              data-testid={`confirm-delete-${item.complaintCode}`}
                              className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                            >
                              {deletingId === item.id ? t.deletingReport : t.confirmDeleteBtn}
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-md border border-[#DCE8EF] bg-white hover:bg-[#F6FAFB] text-[#475D56] text-xs font-semibold whitespace-nowrap cursor-pointer"
                            >
                              {t.cancelBtn}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setConfirmDeleteId(item.id);
                            }}
                            data-testid={`delete-btn-${item.complaintCode}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-semibold text-red-700 whitespace-nowrap cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{t.deleteReportBtn}</span>
                          </button>
                        ))}
                    </div>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

import React, { useState } from 'react';
import {
  ArrowRight,
  Camera,
  ClipboardList,
  MapPin,
  ShieldCheck,
  Trash2,
  Truck,
} from 'lucide-react';
import { canDeleteComplaint, Language } from '../utils/gramseva';
import { getTranslations } from '../i18n/translations';
import { apiRequest } from '../lib/api';
import { OverviewResponse, PageView, UserProfile } from '../types';
import {
  CategoryIcon,
  ComplaintStatusLabel,
  ResilientPhoto,
} from './StatusIndicator';

const HERO_IMAGE_PATH = '/src/assets/images/hero_rural_village_1796664000179.jpg';

interface OverviewPageProps {
  lang: Language;
  overview: OverviewResponse | null;
  loading: boolean;
  user: UserProfile | null;
  onNavigate: (page: PageView) => void;
  onOpenAuth: (role?: 'villager' | 'driver' | 'admin') => void;
  onComplaintDeleted: (deletedId: number) => void;
}

export function OverviewPage({
  lang,
  overview,
  loading,
  user,
  onNavigate,
  onOpenAuth,
  onComplaintDeleted,
}: OverviewPageProps) {
  const t = getTranslations(lang);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const handleDelete = async (complaintId: number) => {
    setDeletingId(complaintId);
    try {
      await apiRequest(`/api/complaints/${complaintId}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      onComplaintDeleted(complaintId);
    } catch {
      // Keep UI clean; MyComplaintsPage provides detailed error messaging
    } finally {
      setDeletingId(null);
    }
  };
  const stats = overview?.stats ?? {
    total: 0,
    pending: 0,
    inProgress: 0,
    resolved: 0,
    activeVehicles: 0,
    totalVehicles: 0,
  };

  return (
    <div className="space-y-12 pb-12">
      {/* 2-Column Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-[#DCE8EF] rounded-2xl p-6 sm:p-8 lg:p-10">
          <div className="space-y-5">
            <p className="text-sm font-semibold text-[#15803D]">
              {t.brandTagline}
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold tracking-tight text-[#0F241D] leading-[1.15]">
              {t.heroTitle}
            </h1>
            <p className="text-base sm:text-lg text-[#475D56] leading-relaxed max-w-2xl">
              {t.heroSubtitle}
            </p>
          </div>

          <div className="mt-8 flex flex-col sm:flex-row gap-3.5">
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className="min-h-[48px] px-6 py-3.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-base inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Camera className="w-5 h-5 shrink-0" />
              <span>{t.heroPrimaryCta}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('track')}
              className="min-h-[48px] px-6 py-3.5 rounded-xl bg-[#F0F8FF] hover:bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD] font-semibold text-base inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Truck className="w-5 h-5 shrink-0" />
              <span>{t.heroSecondaryCta}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-[#DCE8EF] bg-[#E8F4FA] min-h-[260px]">
          <ResilientPhoto
            src={HERO_IMAGE_PATH}
            alt="Karnataka Gram Panchayat office and clean village lane"
            className="w-full h-full lg:h-full object-cover"
          />
        </div>
      </section>

      {/* Full-Width 4-Column KPI Strip */}
      <section aria-label="Panchayat statistics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: t.statTotalComplaints, value: stats.total, tone: 'text-[#0F241D]' },
          { label: t.statPending, value: stats.pending, tone: 'text-[#B45309]' },
          { label: t.statInProgress, value: stats.inProgress, tone: 'text-[#0369A1]' },
          { label: t.statResolved, value: stats.resolved, tone: 'text-[#15803D]' },
        ].map((metric) => (
          <div
            key={metric.label}
            className="bg-white border border-[#DCE8EF] rounded-xl px-5 py-5"
          >
            <p className="text-sm font-medium text-[#475D56]">{metric.label}</p>
            <p className={`mt-2 text-3xl font-bold font-mono tabular-nums ${metric.tone}`}>
              {loading ? '—' : metric.value}
            </p>
          </div>
        ))}
      </section>

      {/* Large Rural-Friendly Citizen & Role Service Buttons */}
      <section className="space-y-4">
        <h2 className="text-xl sm:text-2xl font-bold text-[#0F241D]">
          {t.quickActionsTitle}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="text-left bg-white hover:bg-[#F2FBF5] border border-[#DCE8EF] hover:border-[#86EFAC] rounded-xl p-5 transition-colors cursor-pointer min-h-[120px] flex flex-col justify-between"
          >
            <div className="w-11 h-11 rounded-lg bg-[#DCFCE7] text-[#15803D] flex items-center justify-center">
              <Camera className="w-6 h-6" />
            </div>
            <div className="mt-4">
              <p className="text-base font-bold text-[#0F241D]">{t.navReport}</p>
              <p className="text-sm text-[#475D56] mt-0.5">{t.step1Desc}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('complaints')}
            className="text-left bg-white hover:bg-[#F0F8FF] border border-[#DCE8EF] hover:border-[#7DD3FC] rounded-xl p-5 transition-colors cursor-pointer min-h-[120px] flex flex-col justify-between"
          >
            <div className="w-11 h-11 rounded-lg bg-[#E0F2FE] text-[#0369A1] flex items-center justify-center">
              <ClipboardList className="w-6 h-6" />
            </div>
            <div className="mt-4">
              <p className="text-base font-bold text-[#0F241D]">{t.navMyComplaints}</p>
              <p className="text-sm text-[#475D56] mt-0.5">{t.step2Desc}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('track')}
            className="text-left bg-white hover:bg-[#F0F8FF] border border-[#DCE8EF] hover:border-[#7DD3FC] rounded-xl p-5 transition-colors cursor-pointer min-h-[120px] flex flex-col justify-between"
          >
            <div className="w-11 h-11 rounded-lg bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center">
              <Truck className="w-6 h-6" />
            </div>
            <div className="mt-4">
              <p className="text-base font-bold text-[#0F241D]">{t.navTrackVehicle}</p>
              <p className="text-sm text-[#475D56] mt-0.5">{t.step3Desc}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              if (user?.role === 'admin') onNavigate('admin');
              else if (user?.role === 'driver') onNavigate('driver');
              else onOpenAuth('admin');
            }}
            className="text-left bg-white hover:bg-[#F2FBF5] border border-[#DCE8EF] hover:border-[#86EFAC] rounded-xl p-5 transition-colors cursor-pointer min-h-[120px] flex flex-col justify-between"
          >
            <div className="w-11 h-11 rounded-lg bg-[#DCFCE7] text-[#15803D] flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="mt-4">
              <p className="text-base font-bold text-[#0F241D]">
                {user?.role === 'driver' ? t.navDriver : t.navAdmin}
              </p>
              <p className="text-sm text-[#475D56] mt-0.5">
                {lang === 'kn'
                  ? 'ಪಂಚಾಯತಿ ಅಧಿಕಾರಿಗಳು ಮತ್ತು ವಾಹನ ಚಾಲಕರ ಲಾಗಿನ್'
                  : 'Panchayat Officer console & Driver live GPS duty portal'}
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Recent Village Activity */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl sm:text-2xl font-bold text-[#0F241D]">
            {t.recentVillageActivity}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('complaints')}
            className="text-sm font-semibold text-[#15803D] hover:text-[#166534] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <span>{t.viewAllComplaints}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {(overview?.recentComplaints ?? []).slice(0, 3).map((item) => (
            <article
              key={item.id}
              className="bg-white border border-[#DCE8EF] rounded-xl overflow-hidden flex flex-col"
            >
              <ResilientPhoto
                src={item.photoUrl}
                alt={`${item.village} - ${t.categories[item.category]}`}
                className="w-full h-44 object-cover"
              />
              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#475D56]">
                    <span className="font-mono font-semibold text-[#0F241D] tabular-nums">
                      {item.complaintCode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{item.village}</span>
                  </div>

                  <div className="flex items-center gap-2 text-[#0F241D]">
                    <CategoryIcon category={item.category} className="w-4 h-4 text-[#15803D] shrink-0" />
                    <h3 className="text-base font-bold">
                      {t.categories[item.category]}
                    </h3>
                  </div>

                  <p className="text-sm text-[#475D56] line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#EBF2F5] flex flex-wrap items-center justify-between gap-2">
                  <ComplaintStatusLabel status={item.status} lang={lang} />
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#5B756D] inline-flex items-center gap-1 font-mono tabular-nums">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      {item.latitude.toFixed(3)}, {item.longitude.toFixed(3)}
                    </span>
                    {canDeleteComplaint(user, item) &&
                      (confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingId === item.id}
                            onClick={() => handleDelete(item.id)}
                            className="px-2 py-1 rounded-md bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                          >
                            {deletingId === item.id ? t.deletingReport : t.confirmDeleteBtn}
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === item.id}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-md border border-[#DCE8EF] bg-white text-[#475D56] text-xs font-semibold cursor-pointer"
                          >
                            {t.cancelBtn}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          data-testid={`overview-delete-btn-${item.complaintCode}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-semibold text-red-700 whitespace-nowrap cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.deleteReportBtn}</span>
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

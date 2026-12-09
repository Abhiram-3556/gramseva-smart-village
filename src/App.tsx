import React, { useCallback, useEffect, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  Bell,
  Camera,
  ClipboardList,
  Home,
  LogOut,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { auth } from './lib/firebase';
import { apiRequest, createLiveSocket, setAuthToken } from './lib/api';
import { Language } from './utils/gramseva';
import { getTranslations } from './i18n/translations';
import {
  ComplaintRecord,
  NotificationRecord,
  OverviewResponse,
  PageView,
  ScheduleRecord,
  UserProfile,
  UserRole,
  VehicleRecord,
} from './types';
import { OverviewPage } from './components/OverviewPage';
import { ReportProblemPage } from './components/ReportProblemPage';
import { MyComplaintsPage } from './components/MyComplaintsPage';
import { TrackVehiclePage } from './components/TrackVehiclePage';
import { DriverPortalPage } from './components/DriverPortalPage';
import { AdminDashboardPage } from './components/AdminDashboardPage';
import { AuthModal } from './components/AuthModal';

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [page, setPage] = useState<PageView>('overview');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialRole, setAuthInitialRole] = useState<UserRole>('villager');
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [schedules, setSchedules] = useState<ScheduleRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const t = getTranslations(lang);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [page]);

  const loadCoreData = useCallback(async () => {
    try {
      const [overviewRes, complaintsRes, vehiclesRes, schedulesRes] = await Promise.all([
        apiRequest<OverviewResponse>('/api/overview'),
        apiRequest<{ complaints: ComplaintRecord[] }>('/api/complaints'),
        apiRequest<{ vehicles: VehicleRecord[] }>('/api/vehicles'),
        apiRequest<{ schedules: ScheduleRecord[] }>('/api/schedules'),
      ]);
      setOverview(overviewRes);
      setComplaints(complaintsRes.complaints);
      setVehicles(vehiclesRes.vehicles);
      setSchedules(schedulesRes.schedules);
    } catch (err) {
      console.error('Failed to load GramSeva data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      return;
    }
    try {
      const res = await apiRequest<{ notifications: NotificationRecord[] }>(
        '/api/notifications'
      );
      setNotifications(res.notifications);
    } catch {
      // Ignore if unauthenticated
    }
  }, [user]);

  useEffect(() => {
    loadCoreData();
  }, [loadCoreData]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  // Real-time WebSocket updates for complaints, live GPS vehicles, and notifications
  useEffect(() => {
    const disconnect = createLiveSocket((event) => {
      if (event.type === 'complaint:created' && event.payload) {
        const created = event.payload as ComplaintRecord;
        setComplaints((prev) =>
          prev.some((c) => c.id === created.id) ? prev : [created, ...prev]
        );
        loadCoreData();
      } else if (event.type === 'complaint:updated' && event.payload) {
        const updated = event.payload as ComplaintRecord;
        setComplaints((prev) =>
          prev.map((c) => (c.id === updated.id ? updated : c))
        );
        loadCoreData();
      } else if (event.type === 'complaint:deleted' && event.payload) {
        const deleted = event.payload as { id: number };
        setComplaints((prev) => prev.filter((c) => c.id !== deleted.id));
        loadCoreData();
        loadNotifications();
      } else if (
        (event.type === 'vehicle:location' || event.type === 'vehicle:updated') &&
        event.payload
      ) {
        const updated = event.payload as VehicleRecord;
        setVehicles((prev) => {
          const exists = prev.some((v) => v.id === updated.id);
          return exists
            ? prev.map((v) => (v.id === updated.id ? updated : v))
            : [...prev, updated];
        });
      } else if (event.type === 'notification:new' && event.payload) {
        const notif = event.payload as NotificationRecord;
        setNotifications((prev) =>
          prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev]
        );
      } else if (event.type === 'schedule:created') {
        loadCoreData();
      }
    });
    return disconnect;
  }, [loadCoreData, loadNotifications]);

  const openAuth = (role: UserRole = 'villager') => {
    setAuthInitialRole(role);
    setAuthModalOpen(true);
  };

  const handleAuthenticated = (authedUser: UserProfile) => {
    setUser(authedUser);
    loadCoreData();
    if (authedUser.role === 'admin') {
      setPage('admin');
    } else if (authedUser.role === 'driver') {
      setPage('driver');
    }
  };

  const handleSignOut = async () => {
    setAuthToken(null);
    setUser(null);
    setNotifications([]);
    try {
      await signOut(auth);
    } catch {
      // Local token sign-out does not require active Firebase session
    }
    if (page === 'admin' || page === 'driver') {
      setPage('overview');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // Ignore
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const navItems: Array<{ id: PageView; label: string }> = [
    { id: 'overview', label: t.navOverview },
    { id: 'report', label: t.navReport },
    { id: 'complaints', label: t.navMyComplaints },
    { id: 'track', label: t.navTrackVehicle },
    ...(user?.role === 'admin'
      ? [{ id: 'admin' as PageView, label: t.navAdmin }]
      : user?.role === 'driver'
      ? [{ id: 'driver' as PageView, label: t.navDriver }]
      : []),
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F6FAFB] text-[#0F241D]">
      {/* Demo Key Quota Banner (Google Maps Platform Case A) */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#DCE8EF] h-[56px] sm:h-[64px]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setPage('overview')}
            className="text-xl font-extrabold tracking-tight text-[#15803D] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.brand}
          </button>

          {/* Zone 2: 4-5 Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-semibold text-[#475D56]"
          >
            {navItems.map((item) => {
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPage(item.id)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#15803D] text-[#0F241D]'
                      : 'border-transparent hover:text-[#0F241D]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Language Switch + Account Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div
              role="group"
              aria-label="Language switch"
              className="flex items-center p-0.5 bg-[#F0F8FF] border border-[#DCE8EF] rounded-lg"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  lang === 'en'
                    ? 'bg-white text-[#0F241D] shadow-xs'
                    : 'text-[#475D56] hover:text-[#0F241D]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('kn')}
                aria-pressed={lang === 'kn'}
                className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  lang === 'kn'
                    ? 'bg-white text-[#0F241D] shadow-xs'
                    : 'text-[#475D56] hover:text-[#0F241D]'
                }`}
              >
                ಕನ್ನಡ
              </button>
            </div>

            {user && (
              <button
                type="button"
                onClick={() => setNotifDrawerOpen(true)}
                aria-label={`${t.notifications}${unreadCount > 0 ? ` (${unreadCount})` : ''}`}
                className="relative min-w-[40px] min-h-[40px] rounded-lg hover:bg-[#F0F8FF] flex items-center justify-center text-[#0F241D] cursor-pointer"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#15803D] text-white text-[10px] font-bold font-mono flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline text-xs font-semibold text-[#0F241D] max-w-[120px] truncate">
                  {user.name}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label={t.signOut}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DCE8EF] hover:bg-[#F0F8FF] text-xs font-semibold text-[#475D56] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t.signOut}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuth('villager')}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.signIn}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-24 md:pb-12">
        {page === 'overview' && (
          <OverviewPage
            lang={lang}
            overview={overview}
            loading={loading}
            user={user}
            onNavigate={setPage}
            onOpenAuth={openAuth}
            onComplaintDeleted={(deletedId) => {
              setComplaints((prev) => prev.filter((c) => c.id !== deletedId));
              loadCoreData();
              loadNotifications();
            }}
          />
        )}

        {page === 'report' && (
          <ReportProblemPage
            lang={lang}
            user={user}
            onOpenAuth={openAuth}
            onComplaintCreated={(created) => {
              setComplaints((prev) =>
                prev.some((c) => c.id === created.id) ? prev : [created, ...prev]
              );
              loadCoreData();
              loadNotifications();
            }}
            onComplaintDeleted={(deletedId) => {
              setComplaints((prev) => prev.filter((c) => c.id !== deletedId));
              loadCoreData();
              loadNotifications();
            }}
            onGoToComplaints={() => setPage('complaints')}
          />
        )}

        {page === 'complaints' && (
          <MyComplaintsPage
            lang={lang}
            user={user}
            complaints={complaints}
            loading={loading}
            onReportNew={() => setPage('report')}
            onOpenAuth={openAuth}
            onComplaintDeleted={(deletedId) => {
              setComplaints((prev) => prev.filter((c) => c.id !== deletedId));
              loadCoreData();
              loadNotifications();
            }}
          />
        )}

        {page === 'track' && (
          <TrackVehiclePage
            lang={lang}
            vehicles={vehicles}
            schedules={schedules}
            loading={loading}
            user={user}
            onOpenDriverPortal={() => {
              if (user?.role === 'driver' || user?.role === 'admin') {
                setPage('driver');
              } else {
                openAuth('driver');
              }
            }}
          />
        )}

        {page === 'driver' && (
          <DriverPortalPage
            lang={lang}
            user={user}
            vehicles={vehicles}
            onOpenAuth={openAuth}
            onVehicleUpdated={(updated) => {
              setVehicles((prev) =>
                prev.map((v) => (v.id === updated.id ? updated : v))
              );
            }}
          />
        )}

        {page === 'admin' && (
          <AdminDashboardPage
            lang={lang}
            user={user}
            complaints={complaints}
            vehicles={vehicles}
            schedules={schedules}
            onOpenAuth={openAuth}
            onComplaintUpdated={(updated) => {
              setComplaints((prev) =>
                prev.map((c) => (c.id === updated.id ? updated : c))
              );
              loadCoreData();
              loadNotifications();
            }}
            onComplaintDeleted={(deletedId) => {
              setComplaints((prev) => prev.filter((c) => c.id !== deletedId));
              loadCoreData();
              loadNotifications();
            }}
            onRefreshAll={loadCoreData}
          />
        )}
      </main>

      {/* Quiet Civic Footer (desktop) */}
      <footer className="hidden md:block border-t border-[#DCE8EF] bg-white py-5">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-xs text-[#5B756D]">
          <span>
            {t.brand} · {t.brandTagline}
          </span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => openAuth('driver')}
              className="hover:text-[#0F241D] cursor-pointer"
            >
              {t.roleDriver}
            </button>
            <button
              type="button"
              onClick={() => (user?.role === 'admin' ? setPage('admin') : openAuth('admin'))}
              className="hover:text-[#0F241D] cursor-pointer"
            >
              {t.roleAdmin}
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar (58px + 56px top bar = 114px <= 15% of 844px mobile viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[58px] bg-white/95 backdrop-blur-md border-t border-[#DCE8EF] grid grid-cols-5 items-center"
      >
        {(
          [
            { id: 'overview' as PageView, label: t.mobileNavHome, Icon: Home },
            { id: 'report' as PageView, label: t.mobileNavReport, Icon: Camera },
            { id: 'complaints' as PageView, label: t.mobileNavComplaints, Icon: ClipboardList },
            { id: 'track' as PageView, label: t.mobileNavTrack, Icon: Truck },
            {
              id: (user?.role === 'driver' ? 'driver' : 'admin') as PageView,
              label: user?.role === 'driver' ? t.mobileNavDriver : t.mobileNavAdmin,
              Icon: ShieldCheck,
            },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = page === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id === 'admin' && user?.role !== 'admin') {
                  openAuth('admin');
                } else {
                  setPage(id);
                }
              }}
              className={`h-full flex flex-col items-center justify-center gap-0.5 px-1 cursor-pointer ${
                active ? 'text-[#15803D]' : 'text-[#5B756D]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold truncate max-w-full">
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Notifications Drawer */}
      {notifDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="notif-drawer-title"
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
        >
          <div className="bg-white w-full max-w-md h-full flex flex-col border-l border-[#DCE8EF] shadow-xl">
            <div className="px-5 py-4 border-b border-[#EBF2F5] flex items-center justify-between">
              <h2 id="notif-drawer-title" className="text-lg font-bold text-[#0F241D]">
                {t.notifications}
              </h2>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-xs font-semibold text-[#15803D] hover:underline cursor-pointer"
                  >
                    {t.markAllRead}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotifDrawerOpen(false)}
                  aria-label="Close notifications"
                  className="min-w-[40px] min-h-[40px] rounded-lg hover:bg-[#F0F8FF] flex items-center justify-center text-[#475D56] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#EBF2F5]">
              {notifications.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#5B756D]">{t.noNotifications}</p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 space-y-1 ${n.isRead ? 'bg-white' : 'bg-[#F2FBF5]'}`}
                  >
                    <p className="text-sm font-bold text-[#0F241D]">
                      {lang === 'kn' ? n.titleKn : n.titleEn}
                    </p>
                    <p className="text-xs text-[#475D56] leading-relaxed">
                      {lang === 'kn' ? n.messageKn : n.messageEn}
                    </p>
                    <p className="text-[11px] font-mono text-[#5B756D] tabular-nums">
                      {new Date(n.createdAt).toLocaleString(
                        lang === 'kn' ? 'kn-IN' : 'en-IN',
                        { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
                      )}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Multi-Role Auth Modal */}
      <AuthModal
        open={authModalOpen}
        initialRole={authInitialRole}
        lang={lang}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ShieldCheck, Truck, User, X } from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiRequest, setAuthToken } from '../lib/api';
import { KARNATAKA_VILLAGES, Language } from '../utils/gramseva';
import { getTranslations } from '../i18n/translations';
import { UserProfile, UserRole } from '../types';

interface AuthModalProps {
  open: boolean;
  initialRole: UserRole;
  lang: Language;
  onClose: () => void;
  onAuthenticated: (user: UserProfile) => void;
}

export function AuthModal({
  open,
  initialRole,
  lang,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const t = getTranslations(lang);
  const [roleTab, setRoleTab] = useState<UserRole>(initialRole);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Villager fields
  const [villagerName, setVillagerName] = useState('');
  const [villagerMobile, setVillagerMobile] = useState('');
  const [villagerVillage, setVillagerVillage] = useState<string>('');

  // Driver fields
  const [driverMobile, setDriverMobile] = useState('9845099881');
  const [driverPin, setDriverPin] = useState('');

  // Admin fields
  const [adminStatus, setAdminStatus] = useState<{
    hasEnvPasscode: boolean;
    isAdminClaimed: boolean;
  } | null>(null);
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');

  useEffect(() => {
    if (open) {
      setRoleTab(initialRole);
      setError(null);
      apiRequest<{ hasEnvPasscode: boolean; isAdminClaimed: boolean }>(
        '/api/auth/admin-status'
      )
        .then(setAdminStatus)
        .catch(() => setAdminStatus({ hasEnvPasscode: false, isAdminClaimed: true }));
    }
  }, [open, initialRole]);

  if (!open) return null;

  const handleVillagerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/villager',
        {
          method: 'POST',
          body: JSON.stringify({
            name: villagerName,
            mobile: villagerMobile,
            village: villagerVillage,
          }),
        }
      );
      setAuthToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleDriverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/driver',
        {
          method: 'POST',
          body: JSON.stringify({
            mobile: driverMobile,
            pin: driverPin,
          }),
        }
      );
      setAuthToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Driver sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const isClaimMode = adminStatus && !adminStatus.isAdminClaimed;

    if (isClaimMode) {
      if (adminPassword.length < 8) {
        setError('Admin password must be at least 8 characters long.');
        return;
      }
      if (adminPassword !== adminConfirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setBusy(true);
    try {
      const endpoint = isClaimMode ? '/api/auth/admin/claim' : '/api/auth/admin/login';
      const res = await apiRequest<{ token: string; user: UserProfile }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ password: adminPassword }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      setAuthToken(idToken);
      const me = await apiRequest<{ user: UserProfile }>('/api/auth/me');
      onAuthenticated(me.user);
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or failed.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
    >
      <div className="bg-white border border-[#DCE8EF] rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-6 sm:p-8 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-2xl font-bold text-[#0F241D]">
              {t.authTitle}
            </h2>
            <p className="text-sm text-[#475D56] mt-1">{t.authSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="min-w-[44px] min-h-[44px] rounded-lg hover:bg-[#F0F8FF] flex items-center justify-center text-[#475D56] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Role Selector Tabs */}
        <div
          role="tablist"
          aria-label="Account role"
          className="mt-6 grid grid-cols-3 gap-1.5 p-1 bg-[#F0F8FF] border border-[#DCE8EF] rounded-xl"
        >
          {(
            [
              { id: 'villager', label: t.roleVillager, Icon: User },
              { id: 'driver', label: t.roleDriver, Icon: Truck },
              { id: 'admin', label: t.roleAdmin, Icon: ShieldCheck },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = roleTab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setRoleTab(id);
                  setError(null);
                }}
                className={`min-h-[44px] px-2 py-2 rounded-lg text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#15803D] text-white'
                    : 'text-[#475D56] hover:text-[#0F241D]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        {/* Villager Registration / Login */}
        {roleTab === 'villager' && (
          <div className="mt-6 space-y-5">
            <form onSubmit={handleVillagerSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="villager-name"
                  className="block text-sm font-semibold text-[#0F241D] mb-1.5"
                >
                  {t.villagerNameLabel}
                </label>
                <input
                  id="villager-name"
                  type="text"
                  required
                  value={villagerName}
                  onChange={(e) => setVillagerName(e.target.value)}
                  placeholder={t.villagerNamePlaceholder}
                  className="w-full min-h-[46px] px-4 rounded-xl border border-[#C6DAE4] bg-white text-[#0F241D] text-base focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                />
              </div>

              <div>
                <label
                  htmlFor="villager-mobile"
                  className="block text-sm font-semibold text-[#0F241D] mb-1.5"
                >
                  {t.mobileLabel}
                </label>
                <input
                  id="villager-mobile"
                  type="tel"
                  required
                  inputMode="numeric"
                  value={villagerMobile}
                  onChange={(e) => setVillagerMobile(e.target.value)}
                  placeholder={t.mobilePlaceholder}
                  className="w-full min-h-[46px] px-4 rounded-xl border border-[#C6DAE4] bg-white text-[#0F241D] font-mono tabular-nums text-base focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                />
              </div>

              <div>
                <label
                  htmlFor="villager-village"
                  className="block text-sm font-semibold text-[#0F241D] mb-1.5"
                >
                  {t.villageLabel}
                </label>
                <input
                  id="villager-village"
                  type="text"
                  required
                  list="gramseva-villages-auth"
                  value={villagerVillage}
                  onChange={(e) => setVillagerVillage(e.target.value)}
                  placeholder={t.villagePlaceholder}
                  className="w-full min-h-[46px] px-4 rounded-xl border border-[#C6DAE4] bg-white text-[#0F241D] text-base focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                />
                <datalist id="gramseva-villages-auth">
                  {KARNATAKA_VILLAGES.map((v) => (
                    <option key={v.name} value={v.name}>
                      {lang === 'kn' ? `${v.nameKn} (${v.name})` : v.name}
                    </option>
                  ))}
                </datalist>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white font-semibold text-base transition-colors cursor-pointer"
              >
                {busy ? '...' : t.villagerLoginBtn}
              </button>
            </form>

            <div className="flex items-center gap-3 text-xs text-[#5B756D]">
              <div className="h-px flex-1 bg-[#DCE8EF]" />
              <span>{t.authOrDivider}</span>
              <div className="h-px flex-1 bg-[#DCE8EF]" />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-white hover:bg-[#F6FAFB] border border-[#C6DAE4] text-[#0F241D] font-semibold text-sm transition-colors cursor-pointer"
            >
              {t.googleSignInBtn}
            </button>
          </div>
        )}

        {/* Vehicle Driver Login */}
        {roleTab === 'driver' && (
          <form onSubmit={handleDriverSubmit} className="mt-6 space-y-4">
            <p className="text-xs text-[#0369A1] bg-[#F0F8FF] border border-[#BAE6FD] rounded-xl p-3">
              {t.driverHint}
            </p>
            <div>
              <label
                htmlFor="driver-mobile"
                className="block text-sm font-semibold text-[#0F241D] mb-1.5"
              >
                {t.driverMobileLabel}
              </label>
              <input
                id="driver-mobile"
                type="tel"
                required
                inputMode="numeric"
                value={driverMobile}
                onChange={(e) => setDriverMobile(e.target.value)}
                className="w-full min-h-[46px] px-4 rounded-xl border border-[#C6DAE4] bg-white text-[#0F241D] font-mono tabular-nums text-base focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
              />
            </div>

            <div>
              <label
                htmlFor="driver-pin"
                className="block text-sm font-semibold text-[#0F241D] mb-1.5"
              >
                {t.driverPinLabel}
              </label>
              <input
                id="driver-pin"
                type="password"
                required
                inputMode="numeric"
                value={driverPin}
                onChange={(e) => setDriverPin(e.target.value)}
                placeholder="4321"
                className="w-full min-h-[46px] px-4 rounded-xl border border-[#C6DAE4] bg-white text-[#0F241D] font-mono tabular-nums text-base focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white font-semibold text-base transition-colors cursor-pointer"
            >
              {busy ? '...' : t.driverLoginBtn}
            </button>
          </form>
        )}

        {/* Panchayat Administrator Login / First-Run Claim */}
        {roleTab === 'admin' && (
          <div className="mt-6 space-y-5">
            {adminStatus && !adminStatus.isAdminClaimed ? (
              <form onSubmit={handleAdminSubmit} className="space-y-4">
                <div className="p-3.5 rounded-xl bg-[#F2FBF5] border border-[#BBF7D0]">
                  <p className="text-sm font-bold text-[#15803D]">{t.adminClaimTitle}</p>
                  <p className="text-xs text-[#3F6255] mt-1 leading-relaxed">
                    {t.adminClaimDesc}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="admin-new-password"
                    className="block text-sm font-semibold text-[#0F241D] mb-1.5"
                  >
                    {t.adminNewPasswordLabel}
                  </label>
                  <input
                    id="admin-new-password"
                    type="password"
                    required
                    minLength={8}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    className="w-full min-h-[46px] px-4 rounded-xl border border-[#C6DAE4] bg-white text-[#0F241D] text-base focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-confirm-password"
                    className="block text-sm font-semibold text-[#0F241D] mb-1.5"
                  >
                    {t.adminConfirmPasswordLabel}
                  </label>
                  <input
                    id="admin-confirm-password"
                    type="password"
                    required
                    minLength={8}
                    value={adminConfirmPassword}
                    onChange={(e) => setAdminConfirmPassword(e.target.value)}
                    className="w-full min-h-[46px] px-4 rounded-xl border border-[#C6DAE4] bg-white text-[#0F241D] text-base focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white font-semibold text-base transition-colors cursor-pointer"
                >
                  {busy ? '...' : t.adminClaimBtn}
                </button>
              </form>
            ) : (
              <form onSubmit={handleAdminSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="admin-password"
                    className="block text-sm font-semibold text-[#0F241D] mb-1.5"
                  >
                    {t.adminPasscodeLabel}
                  </label>
                  <input
                    id="admin-password"
                    type="password"
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder={t.adminPasscodePlaceholder}
                    className="w-full min-h-[46px] px-4 rounded-xl border border-[#C6DAE4] bg-white text-[#0F241D] text-base focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white font-semibold text-base transition-colors cursor-pointer"
                >
                  {busy ? '...' : t.adminLoginBtn}
                </button>
              </form>
            )}

            <div className="flex items-center gap-3 text-xs text-[#5B756D]">
              <div className="h-px flex-1 bg-[#DCE8EF]" />
              <span>{t.authOrDivider}</span>
              <div className="h-px flex-1 bg-[#DCE8EF]" />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-white hover:bg-[#F6FAFB] border border-[#C6DAE4] text-[#0F241D] font-semibold text-sm transition-colors cursor-pointer"
            >
              {t.googleSignInBtn}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Crosshair,
  MapPin,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ALLOWED_CATEGORIES,
  ComplaintCategory,
  KARNATAKA_VILLAGES,
  Language,
} from '../utils/gramseva';
import { getTranslations } from '../i18n/translations';
import { apiRequest } from '../lib/api';
import { ComplaintRecord, UserProfile } from '../types';
import { CategoryIcon } from './StatusIndicator';
import { GramSevaMap } from './GramSevaMap';

interface ReportProblemPageProps {
  lang: Language;
  user: UserProfile | null;
  onOpenAuth: (role?: 'villager' | 'driver' | 'admin') => void;
  onComplaintCreated: (complaint: ComplaintRecord) => void;
  onComplaintDeleted: (deletedId: number) => void;
  onGoToComplaints: () => void;
}

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read photo file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const maxDim = 1200;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ReportProblemPage({
  lang,
  user,
  onOpenAuth,
  onComplaintCreated,
  onComplaintDeleted,
  onGoToComplaints,
}: ReportProblemPageProps) {
  const t = getTranslations(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const defaultVillageObj =
    KARNATAKA_VILLAGES.find((v) => v.name === user?.village) ?? KARNATAKA_VILLAGES[0];

  const [category, setCategory] = useState<ComplaintCategory>('damaged_roads');
  const [village, setVillage] = useState<string>(user?.village || defaultVillageObj.name);
  const [description, setDescription] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: defaultVillageObj.lat,
    lng: defaultVillageObj.lng,
  });
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'capturing' | 'captured' | 'error'>('idle');
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedComplaint, setSubmittedComplaint] = useState<ComplaintRecord | null>(null);
  const [confirmDeleteSubmitted, setConfirmDeleteSubmitted] = useState(false);
  const [deletingSubmitted, setDeletingSubmitted] = useState(false);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    if (user?.village) {
      setVillage(user.village);
    }
  }, [user?.village]);

  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraOpen, facingMode]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
    };
  }, []);

  const startLiveCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setCameraError(false);
    setError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(true);
      return;
    }

    // Stop any previous stream first
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        });
      } catch {
        // Fallback to any available camera if facingMode constraint fails
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      streamRef.current = stream;
      setFacingMode(mode);
      setCameraOpen(true);
    } catch {
      setCameraOpen(false);
      setCameraError(true);
    }
  };

  const handleCaptureSnapshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const maxDim = 1200;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, width, height);
      setPhotoUrl(canvas.toDataURL('image/jpeg', 0.85));
    }
    stopCameraStream();
  };

  const handleVillageChange = (newVillage: string) => {
    setVillage(newVillage);
    const match = KARNATAKA_VILLAGES.find((v) => v.name === newVillage);
    if (match && gpsStatus !== 'captured') {
      setCoords({ lat: match.lat, lng: match.lng });
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageFile(file);
      setPhotoUrl(compressed);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to process photo.');
    }
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      setGpsMessage(
        lang === 'kn'
          ? 'ನಿಮ್ಮ ಬ್ರೌಸರ್ GPS ಬೆಂಬಲಿಸುವುದಿಲ್ಲ. ದಯವಿಟ್ಟು ನಕ್ಷೆಯ ಮೇಲೆ ಸ್ಥಳ ಆಯ್ಕೆಮಾಡಿ.'
          : 'Your browser does not support GPS. Tap the map below to set the pin.'
      );
      return;
    }

    setGpsStatus('capturing');
    setGpsMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setGpsStatus('captured');
        setGpsMessage(
          `${t.gpsCaptured} (±${Math.round(pos.coords.accuracy)}m)`
        );
      },
      () => {
        setGpsStatus('error');
        setGpsMessage(
          lang === 'kn'
            ? 'GPS ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಕೆಳಗಿನ ನಕ್ಷೆಯ ಮೇಲೆ ಟ್ಯಾಪ್ ಮಾಡಿ.'
            : 'Location permission denied or unavailable. Tap the map to place your exact pin.'
        );
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!user) {
      onOpenAuth('villager');
      return;
    }

    if (description.trim().length < 10) {
      setError(
        lang === 'kn'
          ? 'ದಯವಿಟ್ಟು ಕನಿಷ್ಠ 10 ಅಕ್ಷರಗಳ ಸಮಸ್ಯೆಯ ವಿವರ ಬರೆಯಿರಿ.'
          : 'Please describe the problem in at least 10 characters.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ complaint: ComplaintRecord }>('/api/complaints', {
        method: 'POST',
        body: JSON.stringify({
          category,
          village,
          description: description.trim(),
          locationLabel: locationLabel.trim() || null,
          photoUrl,
          latitude: coords.lat,
          longitude: coords.lng,
        }),
      });
      setSubmittedComplaint(res.complaint);
      onComplaintCreated(res.complaint);
      setDescription('');
      setLocationLabel('');
      setPhotoUrl(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to submit complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedComplaint) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-[#DCE8EF] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#0F241D]">
              {t.complaintSuccessTitle}
            </h1>
            <p className="text-sm text-[#475D56] mt-1">{t.complaintSuccessDesc}</p>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-[#F0F8FF] border border-[#BAE6FD] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#0369A1]">{t.complaintIdLabel}</p>
            <p
              data-testid="submitted-complaint-id"
              className="text-2xl font-bold font-mono tabular-nums text-[#0F241D] mt-0.5"
            >
              {submittedComplaint.complaintCode}
            </p>
          </div>
          <div className="text-sm text-[#475D56]">
            <p className="font-semibold text-[#0F241D]">{submittedComplaint.village}</p>
            <p>{t.categories[submittedComplaint.category]}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onGoToComplaints}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-base cursor-pointer"
          >
            {t.trackThisComplaint}
          </button>
          <button
            type="button"
            onClick={() => {
              setSubmittedComplaint(null);
              setConfirmDeleteSubmitted(false);
            }}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-white hover:bg-[#F6FAFB] border border-[#C6DAE4] text-[#0F241D] font-semibold text-base cursor-pointer"
          >
            {t.submitAnother}
          </button>

          {confirmDeleteSubmitted ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={deletingSubmitted}
                onClick={async () => {
                  setDeletingSubmitted(true);
                  try {
                    await apiRequest(`/api/complaints/${submittedComplaint.id}`, {
                      method: 'DELETE',
                    });
                    onComplaintDeleted(submittedComplaint.id);
                    setSubmittedComplaint(null);
                    setConfirmDeleteSubmitted(false);
                  } catch (err: unknown) {
                    setError(err instanceof Error ? err.message : t.deleteReportError);
                  } finally {
                    setDeletingSubmitted(false);
                  }
                }}
                className="min-h-[48px] px-4 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-semibold text-sm cursor-pointer"
              >
                {deletingSubmitted ? t.deletingReport : t.confirmDeleteBtn}
              </button>
              <button
                type="button"
                disabled={deletingSubmitted}
                onClick={() => setConfirmDeleteSubmitted(false)}
                className="min-h-[48px] px-4 py-3 rounded-xl bg-white border border-[#C6DAE4] text-[#475D56] font-semibold text-sm cursor-pointer"
              >
                {t.cancelBtn}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteSubmitted(true)}
              className="min-h-[48px] px-5 py-3 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>{t.deleteReportBtn}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F241D]">
          {t.reportTitle}
        </h1>
        <p className="text-base text-[#475D56] mt-1">{t.reportSubtitle}</p>
      </div>

      {!user && (
        <div className="p-5 rounded-xl bg-[#F0F8FF] border border-[#BAE6FD] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm font-medium text-[#0F241D]">{t.loginRequiredToReport}</p>
          <button
            type="button"
            onClick={() => onOpenAuth('villager')}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-sm whitespace-nowrap cursor-pointer"
          >
            {t.signIn}
          </button>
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

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#DCE8EF] rounded-2xl p-6 sm:p-8 space-y-8"
      >
        {/* 1. Problem Category */}
        <fieldset className="space-y-3">
          <legend className="text-base font-bold text-[#0F241D]">
            {t.selectCategory}
          </legend>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {ALLOWED_CATEGORIES.map((cat) => {
              const selected = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  aria-pressed={selected}
                  className={`min-h-[68px] p-3.5 rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#F2FBF5] border-[#15803D] text-[#15803D] ring-1 ring-[#15803D]'
                      : 'bg-white border-[#DCE8EF] text-[#0F241D] hover:bg-[#F6FAFB]'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                      selected
                        ? 'bg-[#15803D] text-white'
                        : 'bg-[#F0F8FF] text-[#0369A1]'
                    }`}
                  >
                    <CategoryIcon category={cat} className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-semibold leading-snug">
                    {t.categories[cat]}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* 2. Live Camera Capture or Gallery Upload */}
        <div className="space-y-3">
          <label className="block text-base font-bold text-[#0F241D]">
            {t.photoLabel}
          </label>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoChange}
            className="sr-only"
            aria-label={t.uploadGalleryBtn}
          />

          {cameraError && (
            <div
              role="alert"
              data-testid="camera-error"
              className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900"
            >
              {t.cameraPermissionError}
            </div>
          )}

          {cameraOpen ? (
            <div className="space-y-3 bg-[#0F241D] rounded-2xl p-4 text-white">
              <div className="flex items-center justify-between gap-2 text-xs text-white/90">
                <span>{t.liveCameraActive}</span>
                <button
                  type="button"
                  onClick={stopCameraStream}
                  aria-label={t.closeCameraBtn}
                  className="min-w-[36px] min-h-[36px] rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full max-h-[360px] rounded-xl bg-black object-cover"
              />
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleCaptureSnapshot}
                  className="flex-1 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>{t.captureSnapshotBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    startLiveCamera(facingMode === 'environment' ? 'user' : 'environment')
                  }
                  className="min-h-[48px] px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>{t.switchCameraBtn}</span>
                </button>
              </div>
            </div>
          ) : photoUrl ? (
            <div className="space-y-3">
              <div className="rounded-xl overflow-hidden border border-[#DCE8EF] max-w-md">
                <img
                  src={photoUrl}
                  alt="Captured village problem preview"
                  className="w-full h-56 object-cover"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => startLiveCamera('environment')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#DCFCE7] text-[#15803D] border border-[#86EFAC] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>{t.openCameraBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#F0F8FF] text-[#0369A1] border border-[#BAE6FD] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{t.changePhoto}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPhotoUrl(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white text-red-700 border border-red-200 font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t.removePhoto}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => startLiveCamera('environment')}
                className="min-h-[116px] rounded-xl border-2 border-dashed border-[#86EFAC] bg-[#F2FBF5] hover:bg-[#DCFCE7] flex flex-col items-center justify-center p-5 text-center transition-colors cursor-pointer"
              >
                <div className="w-11 h-11 rounded-full bg-[#15803D] text-white flex items-center justify-center mb-2">
                  <Camera className="w-5 h-5" />
                </div>
                <span className="text-base font-bold text-[#0F241D]">
                  {t.openCameraBtn}
                </span>
                <span className="text-xs text-[#475D56] mt-0.5">
                  {lang === 'kn' ? 'ಕ್ಯಾಮೆರಾ ಅನುಮತಿಯೊಂದಿಗೆ ನೇರ ಫೋಟೋ' : 'Direct camera shutter access'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[116px] rounded-xl border-2 border-dashed border-[#B6D4E3] bg-[#F6FAFB] hover:bg-[#F0F8FF] flex flex-col items-center justify-center p-5 text-center transition-colors cursor-pointer"
              >
                <div className="w-11 h-11 rounded-full bg-[#E0F2FE] text-[#0369A1] flex items-center justify-center mb-2">
                  <Upload className="w-5 h-5" />
                </div>
                <span className="text-base font-bold text-[#0F241D]">
                  {t.uploadGalleryBtn}
                </span>
                <span className="text-xs text-[#475D56] mt-0.5">{t.photoHelper}</span>
              </button>
            </div>
          )}
        </div>

        {/* 3. Village & Description */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="report-village"
              className="block text-sm font-bold text-[#0F241D] mb-1.5"
            >
              {t.villageLabel}
            </label>
            <input
              id="report-village"
              type="text"
              required
              list="gramseva-villages-report"
              value={village}
              onChange={(e) => handleVillageChange(e.target.value)}
              placeholder={t.villagePlaceholder}
              className="w-full min-h-[46px] px-4 rounded-xl border border-[#C6DAE4] bg-white text-[#0F241D] text-base focus:outline-none focus:ring-2 focus:ring-[#15803D]"
            />
            <datalist id="gramseva-villages-report">
              {KARNATAKA_VILLAGES.map((v) => (
                <option key={v.name} value={v.name}>
                  {lang === 'kn' ? `${v.nameKn} (${v.name})` : v.name}
                </option>
              ))}
            </datalist>
          </div>

          <div>
            <label
              htmlFor="report-landmark"
              className="block text-sm font-bold text-[#0F241D] mb-1.5"
            >
              {t.locationLandmarkLabel}
            </label>
            <input
              id="report-landmark"
              type="text"
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              placeholder={t.locationLandmarkPlaceholder}
              className="w-full min-h-[46px] px-4 rounded-xl border border-[#C6DAE4] bg-white text-[#0F241D] text-base focus:outline-none focus:ring-2 focus:ring-[#15803D]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="report-description"
            className="block text-base font-bold text-[#0F241D] mb-1.5"
          >
            {t.descriptionLabel}
          </label>
          <textarea
            id="report-description"
            rows={4}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t.descriptionPlaceholder}
            className="w-full p-4 rounded-xl border border-[#C6DAE4] bg-white text-[#0F241D] text-base focus:outline-none focus:ring-2 focus:ring-[#15803D]"
          />
        </div>

        {/* 4. GPS Capture & Interactive Map Pin */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-base font-bold text-[#0F241D]">{t.gpsLabel}</p>
              <p className="text-xs text-[#475D56] mt-0.5">{t.gpsClickMapHint}</p>
            </div>
            <button
              type="button"
              onClick={handleCaptureGps}
              disabled={gpsStatus === 'capturing'}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F0F8FF] hover:bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD] font-semibold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Crosshair className="w-4 h-4 shrink-0" />
              <span>{gpsStatus === 'capturing' ? t.capturingGps : t.captureGpsBtn}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[#475D56]">
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums font-medium text-[#0F241D]">
              <MapPin className="w-4 h-4 text-[#15803D]" />
              {coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}
            </span>
            {gpsMessage && (
              <>
                <span aria-hidden="true">·</span>
                <span className={gpsStatus === 'error' ? 'text-[#B45309]' : 'text-[#15803D]'}>
                  {gpsMessage}
                </span>
              </>
            )}
          </div>

          <GramSevaMap
            lang={lang}
            center={coords}
            zoom={15}
            heightClass="h-[280px]"
            interactivePin={coords}
            onSelectPosition={(pos) => {
              setCoords(pos);
              setGpsStatus('captured');
              setGpsMessage(t.gpsCaptured);
            }}
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[52px] px-6 py-3.5 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white font-bold text-base transition-colors cursor-pointer"
        >
          {submitting ? t.submitting : t.submitComplaintBtn}
        </button>
      </form>
    </div>
  );
}

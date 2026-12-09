export type Language = 'en' | 'kn';

export type ComplaintCategory =
  | 'damaged_roads'
  | 'water'
  | 'drainage'
  | 'streetlight'
  | 'garbage'
  | 'other';

export type ComplaintStatus = 'pending' | 'in_progress' | 'resolved';

export type VehicleStatus = 'on_the_way' | 'nearby' | 'arrived' | 'completed';

export type TrackingSource = 'none' | 'device_gps' | 'driver_checkin';

export interface RouteWaypoint {
  name: string;
  nameKn: string;
  lat: number;
  lng: number;
  scheduledTime: string;
}

export const ALLOWED_CATEGORIES: readonly ComplaintCategory[] = [
  'damaged_roads',
  'water',
  'drainage',
  'streetlight',
  'garbage',
  'other',
] as const;

export const ALLOWED_COMPLAINT_STATUSES: readonly ComplaintStatus[] = [
  'pending',
  'in_progress',
  'resolved',
] as const;

export const ALLOWED_VEHICLE_STATUSES: readonly VehicleStatus[] = [
  'on_the_way',
  'nearby',
  'arrived',
  'completed',
] as const;

export const KARNATAKA_VILLAGES = [
  { name: 'Hosahalli', nameKn: 'ಹೊಸಹಳ್ಳಿ', lat: 15.8497, lng: 74.4977 },
  { name: 'Nandigrama', nameKn: 'ನಂದಿಗ್ರಾಮ', lat: 15.8582, lng: 74.5084 },
  { name: 'Kerehalli', nameKn: 'ಕೆರೆಹಳ್ಳಿ', lat: 15.8424, lng: 74.5138 },
  { name: 'Basavanapura', nameKn: 'ಬಸವನಪುರ', lat: 15.8641, lng: 74.4912 },
  { name: 'Chikkamagaluru Grama', nameKn: 'ಚಿಕ್ಕಮಗಳೂರು ಗ್ರಾಮ', lat: 15.8535, lng: 74.4845 },
] as const;

export function generateComplaintCode(year: number, randomHex?: string): string {
  const suffix =
    randomHex ??
    Math.floor(1000 + Math.random() * 9000)
      .toString(10)
      .slice(0, 4);
  return `GS-${year}-${suffix.toUpperCase()}`;
}

export function isValidCoordinate(lat: number, lng: number): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function isValidIndianMobile(mobile: string): boolean {
  const digits = mobile.replace(/\D/g, '');
  return /^[6-9]\d{9}$/.test(digits);
}

export function isSafePhotoUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  if (url.startsWith('/src/assets/images/') && !url.includes('..')) {
    return true;
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) {
    // Limit base64 payload to ~3.5MB
    return url.length <= 4_800_000;
  }
  return false;
}

export interface ComplaintValidationInput {
  category: string;
  description: string;
  village: string;
  latitude: number;
  longitude: number;
  photoUrl?: string | null;
}

export function validateComplaintInput(
  input: ComplaintValidationInput
): { valid: true } | { valid: false; error: string } {
  if (!ALLOWED_CATEGORIES.includes(input.category as ComplaintCategory)) {
    return { valid: false, error: 'Please select a valid problem category.' };
  }
  if (!input.village || input.village.trim().length < 2) {
    return { valid: false, error: 'Please specify a village name.' };
  }
  if (!input.description || input.description.trim().length < 10) {
    return {
      valid: false,
      error: 'Please enter a problem description of at least 10 characters.',
    };
  }
  if (!isValidCoordinate(input.latitude, input.longitude)) {
    return { valid: false, error: 'Valid GPS coordinates are required.' };
  }
  if (!isSafePhotoUrl(input.photoUrl)) {
    return {
      valid: false,
      error: 'Photo must be a valid JPEG, PNG, or WebP image under 3MB.',
    };
  }
  return { valid: true };
}

/**
 * Haversine distance in kilometers between two GPS coordinates.
 */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(3));
}

/**
 * Computes live ETA in minutes using real GPS distance and either observed
 * vehicle speed (if >= 5 km/h) or rural collection truck average speed (18 km/h).
 */
export function estimateLiveEtaMinutes(
  distanceKm: number,
  speedKmh?: number | null
): number {
  if (distanceKm <= 0.12) return 0;
  const effectiveSpeed =
    typeof speedKmh === 'number' && Number.isFinite(speedKmh) && speedKmh >= 5
      ? Math.min(speedKmh, 45)
      : 18;
  return Math.max(1, Math.round((distanceKm / effectiveSpeed) * 60));
}

/**
 * Derives proximity vehicle status from real GPS distance to a target collection point.
 */
export function deriveProximityStatus(
  distanceKm: number,
  currentStatus: VehicleStatus
): VehicleStatus {
  if (currentStatus === 'completed') return 'completed';
  if (distanceKm <= 0.15) return 'arrived';
  if (distanceKm <= 0.8) return 'nearby';
  return 'on_the_way';
}

/**
 * Returns true if the vehicle is actively tracked and within approaching threshold (<= 0.8 km).
 */
export function shouldNotifyApproaching(
  isTrackingActive: boolean,
  distanceKm: number,
  status: VehicleStatus
): boolean {
  if (!isTrackingActive || status === 'completed') return false;
  return distanceKm <= 0.8 || status === 'nearby' || status === 'arrived';
}

export function parseRouteWaypoints(jsonStr: string): RouteWaypoint[] {
  try {
    const parsed = JSON.parse(jsonStr);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RouteWaypoint =>
        item &&
        typeof item.name === 'string' &&
        typeof item.lat === 'number' &&
        typeof item.lng === 'number'
    );
  } catch {
    return [];
  }
}

export function summarizeComplaintStats(
  items: ReadonlyArray<{ status: string }>
): { total: number; pending: number; inProgress: number; resolved: number } {
  let pending = 0;
  let inProgress = 0;
  let resolved = 0;
  for (const item of items) {
    if (item.status === 'pending') pending += 1;
    else if (item.status === 'in_progress') inProgress += 1;
    else if (item.status === 'resolved') resolved += 1;
  }
  return {
    total: items.length,
    pending,
    inProgress,
    resolved,
  };
}

export function parseTimeToMinutes(timeStr: string): number {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return 24 * 60;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

export function sortSchedulesChronologically<T extends { scheduledTime: string; stopOrder: number }>(
  items: ReadonlyArray<T>
): T[] {
  return [...items].sort((a, b) => {
    const diff = parseTimeToMinutes(a.scheduledTime) - parseTimeToMinutes(b.scheduledTime);
    return diff !== 0 ? diff : a.stopOrder - b.stopOrder;
  });
}

export function canDeleteComplaint(
  user: { id: number; role: string } | null | undefined,
  complaint: { userId: number } | null | undefined
): boolean {
  if (!user || !complaint) return false;
  return user.role === 'admin' || user.id === complaint.userId;
}

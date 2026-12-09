import {
  ComplaintCategory,
  ComplaintStatus,
  RouteWaypoint,
  TrackingSource,
  VehicleStatus,
} from './utils/gramseva';

export type UserRole = 'villager' | 'driver' | 'admin';

export type PageView =
  | 'overview'
  | 'report'
  | 'complaints'
  | 'track'
  | 'driver'
  | 'admin';

export interface UserProfile {
  id: number;
  uid: string;
  email: string | null;
  name: string;
  mobile: string | null;
  village: string;
  role: UserRole;
}

export interface ComplaintRecord {
  id: number;
  complaintCode: string;
  userId: number;
  reporterName: string;
  reporterMobile: string;
  village: string;
  category: ComplaintCategory;
  description: string;
  photoUrl: string | null;
  latitude: number;
  longitude: number;
  locationLabel: string | null;
  status: ComplaintStatus;
  assignedWorker: string | null;
  resolutionNotes: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleRecord {
  id: number;
  vehicleId: number;
  village: string;
  areaName: string;
  areaNameKn: string;
  scheduledTime: string;
  daysOfWeek: string;
  stopOrder: number;
  targetLat: number;
  targetLng: number;
}

export interface VehicleRecord {
  id: number;
  vehicleNumber: string;
  name: string;
  driverUserId: number | null;
  driverName: string;
  driverMobile: string;
  routeName: string;
  routeWaypointsJson: string;
  waypoints: RouteWaypoint[];
  schedules: ScheduleRecord[];
  status: VehicleStatus;
  isTrackingActive: boolean;
  trackingSource: TrackingSource;
  currentLat: number | null;
  currentLng: number | null;
  speedKmh: number | null;
  heading: number | null;
  accuracyMeters: number | null;
  lastGpsUpdateAt: string | null;
}

export interface NotificationRecord {
  id: number;
  userId: number | null;
  village: string | null;
  type: string;
  titleEn: string;
  titleKn: string;
  messageEn: string;
  messageKn: string;
  relatedCode: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface OverviewResponse {
  stats: {
    total: number;
    pending: number;
    inProgress: number;
    resolved: number;
    activeVehicles: number;
    totalVehicles: number;
  };
  recentComplaints: ComplaintRecord[];
  schedulesCount: number;
}

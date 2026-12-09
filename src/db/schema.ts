import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// Users table covering Villagers, Drivers, and Panchayat Administrators.
// Supports both Firebase Auth UIDs and mobile/name villager registrations.
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email'),
  name: text('name').notNull(),
  mobile: text('mobile'),
  village: text('village').notNull().default('Belagavi Rural'),
  role: text('role').notNull().default('villager'), // 'villager' | 'driver' | 'admin'
  passwordHash: text('password_hash'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// App configuration key-value table (e.g., first-run admin credential hash when env ADMIN_PASSCODE is unset).
export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Village infrastructure & waste complaints submitted by villagers.
export const complaints = pgTable('complaints', {
  id: serial('id').primaryKey(),
  complaintCode: text('complaint_code').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  reporterName: text('reporter_name').notNull(),
  reporterMobile: text('reporter_mobile').notNull(),
  village: text('village').notNull(),
  category: text('category').notNull(), // damaged_roads | water | drainage | streetlight | garbage | other
  description: text('description').notNull(),
  photoUrl: text('photo_url'),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  locationLabel: text('location_label'),
  status: text('status').notNull().default('pending'), // pending | in_progress | resolved
  assignedWorker: text('assigned_worker'),
  resolutionNotes: text('resolution_notes'),
  resolvedAt: timestamp('resolved_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Garbage collection vehicles with real-time GPS state separated from schedule estimates.
export const vehicles = pgTable('vehicles', {
  id: serial('id').primaryKey(),
  vehicleNumber: text('vehicle_number').notNull().unique(),
  name: text('name').notNull(),
  driverUserId: integer('driver_user_id').references(() => users.id),
  driverName: text('driver_name').notNull(),
  driverMobile: text('driver_mobile').notNull(),
  routeName: text('route_name').notNull(),
  routeWaypointsJson: text('route_waypoints_json').notNull(), // JSON array of { name, nameKn, lat, lng, scheduledTime }
  status: text('status').notNull().default('on_the_way'), // on_the_way | nearby | arrived | completed
  isTrackingActive: boolean('is_tracking_active').notNull().default(false),
  trackingSource: text('tracking_source').notNull().default('none'), // none | device_gps | driver_checkin
  currentLat: doublePrecision('current_lat'),
  currentLng: doublePrecision('current_lng'),
  speedKmh: doublePrecision('speed_kmh'),
  heading: doublePrecision('heading'),
  accuracyMeters: doublePrecision('accuracy_meters'),
  lastGpsUpdateAt: timestamp('last_gps_update_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Daily garbage collection schedules managed by Panchayat administrators.
export const schedules = pgTable('schedules', {
  id: serial('id').primaryKey(),
  vehicleId: integer('vehicle_id')
    .references(() => vehicles.id)
    .notNull(),
  village: text('village').notNull(),
  areaName: text('area_name').notNull(),
  areaNameKn: text('area_name_kn').notNull(),
  scheduledTime: text('scheduled_time').notNull(), // e.g., "07:30 AM"
  daysOfWeek: text('days_of_week').notNull().default('Mon - Sat'),
  stopOrder: integer('stop_order').notNull().default(1),
  targetLat: doublePrecision('target_lat').notNull(),
  targetLng: doublePrecision('target_lng').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Real-time and persistent notifications for villagers and admins.
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id), // null means broadcast to village
  village: text('village'),
  type: text('type').notNull(), // complaint_status | vehicle_approaching | complaint_new
  titleEn: text('title_en').notNull(),
  titleKn: text('title_kn').notNull(),
  messageEn: text('message_en').notNull(),
  messageKn: text('message_kn').notNull(),
  relatedCode: text('related_code'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  complaints: many(complaints),
  vehicles: many(vehicles),
  notifications: many(notifications),
}));

export const complaintsRelations = relations(complaints, ({ one }) => ({
  reporter: one(users, {
    fields: [complaints.userId],
    references: [users.id],
  }),
}));

export const vehiclesRelations = relations(vehicles, ({ one, many }) => ({
  driver: one(users, {
    fields: [vehicles.driverUserId],
    references: [users.id],
  }),
  schedules: many(schedules),
}));

export const schedulesRelations = relations(schedules, ({ one }) => ({
  vehicle: one(vehicles, {
    fields: [schedules.vehicleId],
    references: [vehicles.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
}));

import { desc, eq, or, isNull, asc } from 'drizzle-orm';
import { db } from './index.ts';
import {
  appSettings,
  complaints,
  notifications,
  schedules,
  users,
  vehicles,
} from './schema.ts';
import { hashPassword } from '../lib/security.ts';
import { RouteWaypoint } from '../utils/gramseva.ts';

let seedPromise: Promise<void> | null = null;
let seeded = false;

export async function ensureSeedData(): Promise<void> {
  if (seeded) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const existingVehicles = await db.select({ id: vehicles.id }).from(vehicles).limit(1);
      if (existingVehicles.length > 0) {
        seeded = true;
        return;
      }

      // Seed representative citizen & driver accounts in PostgreSQL
      const [villager] = await db
        .insert(users)
        .values({
          uid: 'villager:9845012345',
          name: 'Ramesh Gowda',
          mobile: '9845012345',
          village: 'Hosahalli',
          role: 'villager',
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: { name: 'Ramesh Gowda', village: 'Hosahalli' },
        })
        .returning();

      const [villager2] = await db
        .insert(users)
        .values({
          uid: 'villager:9845067890',
          name: 'Lakshmi Devi',
          mobile: '9845067890',
          village: 'Nandigrama',
          role: 'villager',
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: { name: 'Lakshmi Devi', village: 'Nandigrama' },
        })
        .returning();

      const [driver] = await db
        .insert(users)
        .values({
          uid: 'driver:9845099881',
          name: 'Manjunath Patil',
          mobile: '9845099881',
          village: 'Hosahalli',
          role: 'driver',
          passwordHash: hashPassword('4321'),
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: { name: 'Manjunath Patil', role: 'driver' },
        })
        .returning();

      const route1Waypoints: RouteWaypoint[] = [
        {
          name: 'Gram Panchayat Office Yard',
          nameKn: 'ಗ್ರಾಮ ಪಂಚಾಯತಿ ಕಚೇರಿ ಆವರಣ',
          lat: 15.8497,
          lng: 74.4977,
          scheduledTime: '07:00 AM',
        },
        {
          name: 'Hosahalli Main Bus Stop',
          nameKn: 'ಹೊಸಹಳ್ಳಿ ಮುಖ್ಯ ಬಸ್ ನಿಲ್ದಾಣ',
          lat: 15.8532,
          lng: 74.5021,
          scheduledTime: '07:25 AM',
        },
        {
          name: 'Nandigrama Primary School Lane',
          nameKn: 'ನಂದಿಗ್ರಾಮ ಸರ್ಕಾರಿ ಶಾಲೆ ರಸ್ತೆ',
          lat: 15.8582,
          lng: 74.5084,
          scheduledTime: '07:55 AM',
        },
        {
          name: 'Kerehalli Temple Circle',
          nameKn: 'ಕೆರೆಹಳ್ಳಿ ದೇವಸ್ಥಾನ ವೃತ್ತ',
          lat: 15.8424,
          lng: 74.5138,
          scheduledTime: '08:30 AM',
        },
      ];

      const route2Waypoints: RouteWaypoint[] = [
        {
          name: 'Basavanapura Milk Dairy',
          nameKn: 'ಬಸವನಪುರ ಹಾಲು ಡೈರಿ',
          lat: 15.8641,
          lng: 74.4912,
          scheduledTime: '08:00 AM',
        },
        {
          name: 'Chikkamagaluru Grama Market',
          nameKn: 'ಚಿಕ್ಕಮಗಳೂರು ಗ್ರಾಮ ಮಾರುಕಟ್ಟೆ',
          lat: 15.8535,
          lng: 74.4845,
          scheduledTime: '08:40 AM',
        },
        {
          name: 'Hosahalli Compost Unit',
          nameKn: 'ಹೊಸಹಳ್ಳಿ ಕಾಂಪೋಸ್ಟ್ ಘಟಕ',
          lat: 15.8472,
          lng: 74.4918,
          scheduledTime: '09:15 AM',
        },
      ];

      const [vehicle1] = await db
        .insert(vehicles)
        .values({
          vehicleNumber: 'KA-22-G-1042',
          name: 'Swachhata Vahini 01',
          driverUserId: driver.id,
          driverName: 'Manjunath Patil',
          driverMobile: '9845099881',
          routeName: 'Hosahalli – Nandigrama – Kerehalli Loop',
          routeWaypointsJson: JSON.stringify(route1Waypoints),
          status: 'on_the_way',
          isTrackingActive: false,
          trackingSource: 'none',
        })
        .onConflictDoNothing()
        .returning();

      const [vehicle2] = await db
        .insert(vehicles)
        .values({
          vehicleNumber: 'KA-22-G-1088',
          name: 'Swachhata Vahini 02',
          driverUserId: driver.id,
          driverName: 'Basavaraj K.',
          driverMobile: '9845099882',
          routeName: 'Basavanapura – West Market Route',
          routeWaypointsJson: JSON.stringify(route2Waypoints),
          status: 'on_the_way',
          isTrackingActive: false,
          trackingSource: 'none',
        })
        .onConflictDoNothing()
        .returning();

      if (vehicle1) {
        await db.insert(schedules).values([
          {
            vehicleId: vehicle1.id,
            village: 'Hosahalli',
            areaName: 'Hosahalli Main Bus Stop & Ward 1',
            areaNameKn: 'ಹೊಸಹಳ್ಳಿ ಮುಖ್ಯ ಬಸ್ ನಿಲ್ದಾಣ ಮತ್ತು ವಾರ್ಡ್ 1',
            scheduledTime: '07:25 AM',
            daysOfWeek: 'Mon - Sat',
            stopOrder: 1,
            targetLat: 15.8532,
            targetLng: 74.5021,
          },
          {
            vehicleId: vehicle1.id,
            village: 'Nandigrama',
            areaName: 'Nandigrama Primary School Lane',
            areaNameKn: 'ನಂದಿಗ್ರಾಮ ಸರ್ಕಾರಿ ಶಾಲೆ ರಸ್ತೆ',
            scheduledTime: '07:55 AM',
            daysOfWeek: 'Mon - Sat',
            stopOrder: 2,
            targetLat: 15.8582,
            targetLng: 74.5084,
          },
          {
            vehicleId: vehicle1.id,
            village: 'Kerehalli',
            areaName: 'Kerehalli Temple Circle & Tank Road',
            areaNameKn: 'ಕೆರೆಹಳ್ಳಿ ದೇವಸ್ಥಾನ ವೃತ್ತ ಮತ್ತು ಕೆರೆ ರಸ್ತೆ',
            scheduledTime: '08:30 AM',
            daysOfWeek: 'Mon - Sat',
            stopOrder: 3,
            targetLat: 15.8424,
            targetLng: 74.5138,
          },
        ]);
      }

      if (vehicle2) {
        await db.insert(schedules).values([
          {
            vehicleId: vehicle2.id,
            village: 'Basavanapura',
            areaName: 'Basavanapura Milk Dairy Square',
            areaNameKn: 'ಬಸವನಪುರ ಹಾಲು ಡೈರಿ ವೃತ್ತ',
            scheduledTime: '08:00 AM',
            daysOfWeek: 'Mon - Sat',
            stopOrder: 1,
            targetLat: 15.8641,
            targetLng: 74.4912,
          },
          {
            vehicleId: vehicle2.id,
            village: 'Chikkamagaluru Grama',
            areaName: 'West Market & Anganwadi Road',
            areaNameKn: 'ಪಶ್ಚಿಮ ಮಾರುಕಟ್ಟೆ ಮತ್ತು ಅಂಗನವಾಡಿ ರಸ್ತೆ',
            scheduledTime: '08:40 AM',
            daysOfWeek: 'Mon - Sat',
            stopOrder: 2,
            targetLat: 15.8535,
            targetLng: 74.4845,
          },
        ]);
      }

      const existingComplaints = await db.select({ id: complaints.id }).from(complaints).limit(1);
      if (existingComplaints.length === 0) {
        await db.insert(complaints).values([
          {
            complaintCode: 'GS-2026-1041',
            userId: villager.id,
            reporterName: villager.name,
            reporterMobile: villager.mobile || '9845012345',
            village: 'Hosahalli',
            category: 'damaged_roads',
            description:
              'Large water-filled pothole on the main asphalt road near Hosahalli bus stand making two-wheeler and school bicycle commute hazardous.',
            photoUrl: '/src/assets/images/complaint_road_sample_1796663997574.jpg',
            latitude: 15.8529,
            longitude: 74.5016,
            locationLabel: 'Hosahalli Main Bus Stand Road',
            status: 'in_progress',
            assignedWorker: 'Prakash Kulkarni (Road Maintenance)',
            resolutionNotes:
              'Gravel filling inspected on site; wet-mix patchwork scheduled with Panchayat tractor crew.',
          },
          {
            complaintCode: 'GS-2026-1042',
            userId: villager2.id,
            reporterName: villager2.name,
            reporterMobile: villager2.mobile || '9845067890',
            village: 'Nandigrama',
            category: 'water',
            description:
              'Community handpump and standpost valve near Ward 2 has been leaking clean drinking water continuously since yesterday morning.',
            photoUrl: '/src/assets/images/complaint_water_sample_1796663998812.jpg',
            latitude: 15.8578,
            longitude: 74.5079,
            locationLabel: 'Nandigrama Ward 2 Standpost',
            status: 'pending',
          },
          {
            complaintCode: 'GS-2026-1043',
            userId: villager.id,
            reporterName: villager.name,
            reporterMobile: villager.mobile || '9845012345',
            village: 'Kerehalli',
            category: 'streetlight',
            description:
              'LED streetlight pole near Kerehalli west lane corner stopped turning on after last week’s storm.',
            photoUrl: '/src/assets/images/complaint_streetlight_sample_1796664000919.jpg',
            latitude: 15.8431,
            longitude: 74.5129,
            locationLabel: 'Kerehalli West Lane Pole #14',
            status: 'resolved',
            assignedWorker: 'Ravi Shankar (Village Electrician)',
            resolutionNotes:
              'Replaced faulty LED driver and timer fuse. Streetlight verified glowing at 6:30 PM.',
            resolvedAt: new Date(Date.now() - 1000 * 60 * 60 * 14),
          },
        ]);

        await db.insert(notifications).values([
          {
            userId: villager.id,
            village: 'Hosahalli',
            type: 'complaint_status',
            titleEn: 'Complaint GS-2026-1041 is In Progress',
            titleKn: 'ದೂರು GS-2026-1041 ಪ್ರಗತಿಯಲ್ಲಿದೆ',
            messageEn:
              'Assigned to Prakash Kulkarni (Road Maintenance). Patchwork crew scheduled.',
            messageKn:
              'ಪ್ರಕಾಶ್ ಕುಲಕರ್ಣಿ (ರಸ್ತೆ ನಿರ್ವಹಣೆ) ಅವರಿಗೆ ನಿಯೋಜಿಸಲಾಗಿದೆ. ದುರಸ್ತಿ ಕಾರ್ಯ ನಿಗದಿಯಾಗಿದೆ.',
            relatedCode: 'GS-2026-1041',
          },
          {
            userId: villager.id,
            village: 'Kerehalli',
            type: 'complaint_status',
            titleEn: 'Complaint GS-2026-1043 Resolved',
            titleKn: 'ದೂರು GS-2026-1043 ಪರಿಹಾರವಾಗಿದೆ',
            messageEn:
              'Replaced faulty LED driver and timer fuse. Streetlight verified working.',
            messageKn:
              'ಹಾಳಾದ LED ಡ್ರೈವರ್ ಮತ್ತು ಫ್ಯೂಸ್ ಬದಲಾಯಿಸಲಾಗಿದೆ. ಬೀದಿ ದೀಪ ಸರಿಯಾಗಿ ಉರಿಯುತ್ತಿದೆ.',
            relatedCode: 'GS-2026-1043',
          },
        ]);
      }

      seeded = true;
    } catch (error) {
      console.error('Seed initialization failed:', error);
      seedPromise = null;
      throw new Error('Failed to initialize application records.', { cause: error });
    }
  })();

  return seedPromise;
}

export async function getUserById(id: number) {
  try {
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('getUserById failed:', error);
    throw new Error('Failed to retrieve user profile.', { cause: error });
  }
}

export async function upsertFirebaseUser(params: {
  uid: string;
  email: string | null;
  name: string;
  role: 'villager' | 'driver' | 'admin';
}) {
  try {
    const [row] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        name: params.name,
        role: params.role,
        village: 'Hosahalli',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: params.email,
          name: params.name,
          role: params.role,
        },
      })
      .returning();
    return row;
  } catch (error) {
    console.error('upsertFirebaseUser failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function upsertVillagerAccount(params: {
  name: string;
  mobile: string;
  village: string;
}) {
  try {
    const cleanMobile = params.mobile.replace(/\D/g, '');
    const uid = `villager:${cleanMobile}`;
    const [row] = await db
      .insert(users)
      .values({
        uid,
        name: params.name.trim(),
        mobile: cleanMobile,
        village: params.village.trim(),
        role: 'villager',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          name: params.name.trim(),
          village: params.village.trim(),
        },
      })
      .returning();
    return row;
  } catch (error) {
    console.error('upsertVillagerAccount failed:', error);
    throw new Error('Failed to save villager registration.', { cause: error });
  }
}

export async function getDriverByMobile(mobile: string) {
  try {
    const cleanMobile = mobile.replace(/\D/g, '');
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.uid, `driver:${cleanMobile}`))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('getDriverByMobile failed:', error);
    throw new Error('Failed to look up driver account.', { cause: error });
  }
}

export async function getOrCreateLocalAdminUser() {
  try {
    const [row] = await db
      .insert(users)
      .values({
        uid: 'admin:panchayat-office',
        name: 'Panchayat Officer',
        email: 'panchayat@gramseva.local',
        village: 'Hosahalli',
        role: 'admin',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { role: 'admin' },
      })
      .returning();
    return row;
  } catch (error) {
    console.error('getOrCreateLocalAdminUser failed:', error);
    throw new Error('Failed to retrieve administrator account.', { cause: error });
  }
}

export async function getSetting(key: string): Promise<string | null> {
  try {
    const rows = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, key))
      .limit(1);
    return rows[0]?.value ?? null;
  } catch (error) {
    console.error('getSetting failed:', error);
    throw new Error('Failed to read application setting.', { cause: error });
  }
}

export async function setSettingIfAbsent(key: string, value: string): Promise<boolean> {
  try {
    const inserted = await db
      .insert(appSettings)
      .values({ key, value })
      .onConflictDoNothing()
      .returning();
    return inserted.length > 0;
  } catch (error) {
    console.error('setSettingIfAbsent failed:', error);
    throw new Error('Failed to store application setting.', { cause: error });
  }
}

export async function listComplaints(userId?: number) {
  try {
    if (typeof userId === 'number') {
      return await db
        .select()
        .from(complaints)
        .where(eq(complaints.userId, userId))
        .orderBy(desc(complaints.createdAt));
    }
    return await db.select().from(complaints).orderBy(desc(complaints.createdAt));
  } catch (error) {
    console.error('listComplaints failed:', error);
    throw new Error('Failed to load complaints.', { cause: error });
  }
}

export async function createComplaintRecord(data: {
  complaintCode: string;
  userId: number;
  reporterName: string;
  reporterMobile: string;
  village: string;
  category: string;
  description: string;
  photoUrl: string | null;
  latitude: number;
  longitude: number;
  locationLabel: string | null;
}) {
  try {
    const [created] = await db.insert(complaints).values(data).returning();
    return created;
  } catch (error) {
    console.error('createComplaintRecord failed:', error);
    throw new Error('Failed to save village complaint.', { cause: error });
  }
}

export async function updateComplaintRecord(
  id: number,
  updates: {
    status: string;
    assignedWorker: string | null;
    resolutionNotes: string | null;
    resolvedAt: Date | null;
  }
) {
  try {
    const [updated] = await db
      .update(complaints)
      .set({
        status: updates.status,
        assignedWorker: updates.assignedWorker,
        resolutionNotes: updates.resolutionNotes,
        resolvedAt: updates.resolvedAt,
        updatedAt: new Date(),
      })
      .where(eq(complaints.id, id))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('updateComplaintRecord failed:', error);
    throw new Error('Failed to update complaint status.', { cause: error });
  }
}

export async function getComplaintById(id: number) {
  try {
    const rows = await db
      .select()
      .from(complaints)
      .where(eq(complaints.id, id))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('getComplaintById failed:', error);
    throw new Error('Failed to look up complaint.', { cause: error });
  }
}

export async function deleteComplaintRecord(id: number) {
  try {
    const [deleted] = await db
      .delete(complaints)
      .where(eq(complaints.id, id))
      .returning();
    if (deleted) {
      await db
        .delete(notifications)
        .where(eq(notifications.relatedCode, deleted.complaintCode));
    }
    return deleted ?? null;
  } catch (error) {
    console.error('deleteComplaintRecord failed:', error);
    throw new Error('Failed to delete complaint.', { cause: error });
  }
}

export async function listVehiclesWithSchedules() {
  try {
    const [vehicleRows, scheduleRows] = await Promise.all([
      db.select().from(vehicles).orderBy(asc(vehicles.id)),
      db.select().from(schedules).orderBy(asc(schedules.stopOrder), asc(schedules.id)),
    ]);

    return vehicleRows.map((v) => ({
      ...v,
      schedules: scheduleRows.filter((s) => s.vehicleId === v.id),
    }));
  } catch (error) {
    console.error('listVehiclesWithSchedules failed:', error);
    throw new Error('Failed to load garbage vehicles and schedules.', { cause: error });
  }
}

export async function getVehicleById(id: number) {
  try {
    const rows = await db.select().from(vehicles).where(eq(vehicles.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('getVehicleById failed:', error);
    throw new Error('Failed to look up vehicle.', { cause: error });
  }
}

export async function createVehicleRecord(data: {
  vehicleNumber: string;
  name: string;
  driverName: string;
  driverMobile: string;
  driverPin: string;
  routeName: string;
  waypoints: RouteWaypoint[];
}) {
  try {
    const cleanMobile = data.driverMobile.replace(/\D/g, '');
    const [driverUser] = await db
      .insert(users)
      .values({
        uid: `driver:${cleanMobile}`,
        name: data.driverName.trim(),
        mobile: cleanMobile,
        village: 'Hosahalli',
        role: 'driver',
        passwordHash: hashPassword(data.driverPin),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          name: data.driverName.trim(),
          passwordHash: hashPassword(data.driverPin),
        },
      })
      .returning();

    const [created] = await db
      .insert(vehicles)
      .values({
        vehicleNumber: data.vehicleNumber.trim().toUpperCase(),
        name: data.name.trim(),
        driverUserId: driverUser.id,
        driverName: data.driverName.trim(),
        driverMobile: cleanMobile,
        routeName: data.routeName.trim(),
        routeWaypointsJson: JSON.stringify(data.waypoints),
        status: 'on_the_way',
        isTrackingActive: false,
        trackingSource: 'none',
      })
      .returning();

    return created;
  } catch (error) {
    console.error('createVehicleRecord failed:', error);
    throw new Error('Failed to register garbage vehicle.', { cause: error });
  }
}

export async function updateVehicleLocationRecord(
  id: number,
  updates: {
    isTrackingActive: boolean;
    trackingSource: string;
    status: string;
    currentLat: number | null;
    currentLng: number | null;
    speedKmh: number | null;
    heading: number | null;
    accuracyMeters: number | null;
    lastGpsUpdateAt: Date | null;
  }
) {
  try {
    const [updated] = await db
      .update(vehicles)
      .set(updates)
      .where(eq(vehicles.id, id))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('updateVehicleLocationRecord failed:', error);
    throw new Error('Failed to update vehicle GPS telemetry.', { cause: error });
  }
}

export async function listSchedules() {
  try {
    return await db
      .select()
      .from(schedules)
      .orderBy(asc(schedules.stopOrder), asc(schedules.id));
  } catch (error) {
    console.error('listSchedules failed:', error);
    throw new Error('Failed to load collection schedules.', { cause: error });
  }
}

export async function createScheduleRecord(data: {
  vehicleId: number;
  village: string;
  areaName: string;
  areaNameKn: string;
  scheduledTime: string;
  daysOfWeek: string;
  stopOrder: number;
  targetLat: number;
  targetLng: number;
}) {
  try {
    const [created] = await db.insert(schedules).values(data).returning();

    // Also append waypoint to vehicle route JSON so the map displays it cleanly
    const vehicle = await getVehicleById(data.vehicleId);
    if (vehicle) {
      let currentWaypoints: RouteWaypoint[] = [];
      try {
        currentWaypoints = JSON.parse(vehicle.routeWaypointsJson);
      } catch {
        currentWaypoints = [];
      }
      currentWaypoints.push({
        name: data.areaName,
        nameKn: data.areaNameKn,
        lat: data.targetLat,
        lng: data.targetLng,
        scheduledTime: data.scheduledTime,
      });
      await db
        .update(vehicles)
        .set({ routeWaypointsJson: JSON.stringify(currentWaypoints) })
        .where(eq(vehicles.id, data.vehicleId));
    }

    return created;
  } catch (error) {
    console.error('createScheduleRecord failed:', error);
    throw new Error('Failed to create garbage collection schedule.', { cause: error });
  }
}

export async function createNotificationRecord(data: {
  userId: number | null;
  village: string | null;
  type: string;
  titleEn: string;
  titleKn: string;
  messageEn: string;
  messageKn: string;
  relatedCode?: string | null;
}) {
  try {
    const [created] = await db
      .insert(notifications)
      .values({
        userId: data.userId,
        village: data.village,
        type: data.type,
        titleEn: data.titleEn,
        titleKn: data.titleKn,
        messageEn: data.messageEn,
        messageKn: data.messageKn,
        relatedCode: data.relatedCode ?? null,
      })
      .returning();
    return created;
  } catch (error) {
    console.error('createNotificationRecord failed:', error);
    throw new Error('Failed to store notification.', { cause: error });
  }
}

export async function listNotificationsForUser(userId: number, village: string, role: string) {
  try {
    if (role === 'admin') {
      return await db
        .select()
        .from(notifications)
        .orderBy(desc(notifications.createdAt))
        .limit(40);
    }
    return await db
      .select()
      .from(notifications)
      .where(
        or(
          eq(notifications.userId, userId),
          eq(notifications.village, village),
          isNull(notifications.userId)
        )
      )
      .orderBy(desc(notifications.createdAt))
      .limit(30);
  } catch (error) {
    console.error('listNotificationsForUser failed:', error);
    throw new Error('Failed to load notifications.', { cause: error });
  }
}

export async function markNotificationsRead(userId: number) {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, userId));
  } catch (error) {
    console.error('markNotificationsRead failed:', error);
    throw new Error('Failed to mark notifications as read.', { cause: error });
  }
}

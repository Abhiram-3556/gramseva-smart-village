import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';

import {
  createComplaintRecord,
  createNotificationRecord,
  createScheduleRecord,
  createVehicleRecord,
  deleteComplaintRecord,
  ensureSeedData,
  getComplaintById,
  getDriverByMobile,
  getOrCreateLocalAdminUser,
  getSetting,
  getVehicleById,
  listComplaints,
  listNotificationsForUser,
  listSchedules,
  listVehiclesWithSchedules,
  markNotificationsRead,
  setSettingIfAbsent,
  updateComplaintRecord,
  updateVehicleLocationRecord,
  upsertVillagerAccount,
} from './src/db/queries.ts';
import {
  AuthRequest,
  optionalAuth,
  requireAdmin,
  requireAuth,
  requireDriverOrAdmin,
} from './src/middleware/auth.ts';
import {
  hashPassword,
  signSessionToken,
  timingSafeEqualString,
  verifyPassword,
} from './src/lib/security.ts';
import {
  ALLOWED_COMPLAINT_STATUSES,
  ALLOWED_VEHICLE_STATUSES,
  calculateDistanceKm,
  canDeleteComplaint,
  deriveProximityStatus,
  generateComplaintCode,
  isValidCoordinate,
  isValidIndianMobile,
  parseRouteWaypoints,
  shouldNotifyApproaching,
  summarizeComplaintStats,
  validateComplaintInput,
  VehicleStatus,
} from './src/utils/gramseva.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;
const ADMIN_HASH_SETTING_KEY = 'panchayat_admin_password_hash';

const app = express();
app.use(express.json({ limit: '5mb' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcastEvent(type: string, payload: unknown) {
  const message = JSON.stringify({ type, payload, timestamp: new Date().toISOString() });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  }
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() }));
});

// Cooldown tracker to avoid spamming approaching alerts on every GPS tick
const lastApproachingAlertByVehicle: Record<string, number> = {};

// --- AUTH ROUTES ---

app.get('/api/auth/admin-status', async (_req, res) => {
  try {
    await ensureSeedData();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const claimedHash = await getSetting(ADMIN_HASH_SETTING_KEY);
    res.json({
      hasEnvPasscode: Boolean(envPasscode),
      isAdminClaimed: Boolean(envPasscode || claimedHash),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to check admin status.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/auth/admin/claim', async (req, res) => {
  try {
    await ensureSeedData();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      return res.status(409).json({
        error: 'Administrator password is already configured on the server.',
      });
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8) {
      return res.status(400).json({
        error: 'Admin password must be at least 8 characters long.',
      });
    }

    const passwordHash = hashPassword(password);
    const created = await setSettingIfAbsent(ADMIN_HASH_SETTING_KEY, passwordHash);
    if (!created) {
      return res.status(409).json({
        error: 'Admin password has already been claimed. Please sign in with your password.',
      });
    }

    const adminUser = await getOrCreateLocalAdminUser();
    const token = signSessionToken({
      userId: adminUser.id,
      uid: adminUser.uid,
      role: 'admin',
    });

    res.status(201).json({
      token,
      user: {
        id: adminUser.id,
        uid: adminUser.uid,
        name: adminUser.name,
        email: adminUser.email,
        mobile: adminUser.mobile,
        village: adminUser.village,
        role: 'admin',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to claim admin setup.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/auth/admin/login', async (req, res) => {
  try {
    await ensureSeedData();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      return res.status(400).json({ error: 'Please enter the administrator password.' });
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    let authorized = false;
    if (envPasscode) {
      authorized = timingSafeEqualString(password, envPasscode);
    } else {
      const storedHash = await getSetting(ADMIN_HASH_SETTING_KEY);
      if (!storedHash) {
        return res.status(403).json({
          error: 'Admin password has not been set up yet. Complete first-run setup first.',
        });
      }
      authorized = verifyPassword(password, storedHash);
    }

    if (!authorized) {
      return res.status(401).json({ error: 'Incorrect administrator password.' });
    }

    const adminUser = await getOrCreateLocalAdminUser();
    const token = signSessionToken({
      userId: adminUser.id,
      uid: adminUser.uid,
      role: 'admin',
    });

    res.json({
      token,
      user: {
        id: adminUser.id,
        uid: adminUser.uid,
        name: adminUser.name,
        email: adminUser.email,
        mobile: adminUser.mobile,
        village: adminUser.village,
        role: 'admin',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Admin login failed.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/auth/villager', async (req, res) => {
  try {
    await ensureSeedData();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
    const village = typeof req.body?.village === 'string' ? req.body.village.trim() : '';

    if (name.length < 2) {
      return res.status(400).json({ error: 'Please enter your full name.' });
    }
    if (!isValidIndianMobile(mobile)) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
    }
    if (village.length < 2) {
      return res.status(400).json({ error: 'Please select or enter your village name.' });
    }

    const user = await upsertVillagerAccount({ name, mobile, village });
    const token = signSessionToken({
      userId: user.id,
      uid: user.uid,
      role: 'villager',
    });

    res.json({
      token,
      user: {
        id: user.id,
        uid: user.uid,
        name: user.name,
        email: user.email,
        mobile: user.mobile,
        village: user.village,
        role: user.role,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Villager registration failed.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/auth/driver', async (req, res) => {
  try {
    await ensureSeedData();
    const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';

    if (!isValidIndianMobile(mobile) || pin.length < 4) {
      return res.status(400).json({ error: 'Enter a valid driver mobile number and 4-digit PIN.' });
    }

    const driver = await getDriverByMobile(mobile);
    if (!driver || !driver.passwordHash || !verifyPassword(pin, driver.passwordHash)) {
      return res.status(401).json({ error: 'Invalid driver mobile number or PIN.' });
    }

    const token = signSessionToken({
      userId: driver.id,
      uid: driver.uid,
      role: 'driver',
    });

    res.json({
      token,
      user: {
        id: driver.id,
        uid: driver.uid,
        name: driver.name,
        email: driver.email,
        mobile: driver.mobile,
        village: driver.village,
        role: 'driver',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Driver sign-in failed.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  res.json({ user: req.authUser });
});

// --- PUBLIC OVERVIEW & DATA ---

app.get('/api/overview', async (_req, res) => {
  try {
    await ensureSeedData();
    const [allComplaints, allVehicles, allSchedules] = await Promise.all([
      listComplaints(),
      listVehiclesWithSchedules(),
      listSchedules(),
    ]);
    const stats = summarizeComplaintStats(allComplaints);
    const activeVehicles = allVehicles.filter((v) => v.isTrackingActive).length;

    res.json({
      stats: {
        ...stats,
        activeVehicles,
        totalVehicles: allVehicles.length,
      },
      recentComplaints: allComplaints.slice(0, 6).map((c) => ({
        id: c.id,
        complaintCode: c.complaintCode,
        userId: c.userId,
        village: c.village,
        category: c.category,
        description: c.description,
        photoUrl: c.photoUrl,
        latitude: c.latitude,
        longitude: c.longitude,
        locationLabel: c.locationLabel,
        status: c.status,
        assignedWorker: c.assignedWorker,
        resolutionNotes: c.resolutionNotes,
        createdAt: c.createdAt,
      })),
      schedulesCount: allSchedules.length,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load village overview.';
    res.status(500).json({ error: message });
  }
});

// --- COMPLAINTS ROUTES ---

app.get('/api/complaints', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const mineOnly = req.query.mine === '1';

    if (mineOnly) {
      if (!req.authUser) {
        return res.status(401).json({ error: 'Please sign in to view your complaints.' });
      }
      const rows = await listComplaints(req.authUser.id);
      return res.json({ complaints: rows });
    }

    const rows = await listComplaints();
    // Redact reporter mobile for non-admin public viewers
    const isAdmin = req.authUser?.role === 'admin';
    const sanitized = rows.map((c) => ({
      ...c,
      reporterMobile:
        isAdmin || req.authUser?.id === c.userId
          ? c.reporterMobile
          : `${c.reporterMobile.slice(0, 2)}******${c.reporterMobile.slice(-2)}`,
    }));
    res.json({ complaints: sanitized });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch complaints.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/complaints', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const user = req.authUser!;
    const category = String(req.body?.category ?? '');
    const description = String(req.body?.description ?? '').trim();
    const village = String(req.body?.village ?? user.village ?? '').trim();
    const latitude = Number(req.body?.latitude);
    const longitude = Number(req.body?.longitude);
    const photoUrl = typeof req.body?.photoUrl === 'string' && req.body.photoUrl ? req.body.photoUrl : null;
    const locationLabel =
      typeof req.body?.locationLabel === 'string' && req.body.locationLabel.trim()
        ? req.body.locationLabel.trim().slice(0, 120)
        : null;

    const validation = validateComplaintInput({
      category,
      description,
      village,
      latitude,
      longitude,
      photoUrl,
    });
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const complaintCode = generateComplaintCode(new Date().getFullYear());
    const created = await createComplaintRecord({
      complaintCode,
      userId: user.id,
      reporterName: user.name,
      reporterMobile: user.mobile || '9845000000',
      village,
      category,
      description,
      photoUrl,
      latitude,
      longitude,
      locationLabel,
    });

    const notif = await createNotificationRecord({
      userId: user.id,
      village,
      type: 'complaint_new',
      titleEn: `Complaint ${created.complaintCode} Registered`,
      titleKn: `ದೂರು ${created.complaintCode} ದಾಖಲಾಗಿದೆ`,
      messageEn: `Your report for ${village} has been sent to the Gram Panchayat Admin Dashboard.`,
      messageKn: `${village} ಗ್ರಾಮದ ನಿಮ್ಮ ದೂರನ್ನು ಗ್ರಾಮ ಪಂಚಾಯತಿ ಆಡಳಿತಕ್ಕೆ ಕಳುಹಿಸಲಾಗಿದೆ.`,
      relatedCode: created.complaintCode,
    });

    broadcastEvent('complaint:created', created);
    broadcastEvent('notification:new', notif);

    res.status(201).json({ complaint: created });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to submit complaint.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/complaints/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid complaint ID.' });
    }

    const status = String(req.body?.status ?? '');
    if (!ALLOWED_COMPLAINT_STATUSES.includes(status as (typeof ALLOWED_COMPLAINT_STATUSES)[number])) {
      return res.status(400).json({ error: 'Invalid complaint status.' });
    }

    const assignedWorker =
      typeof req.body?.assignedWorker === 'string' && req.body.assignedWorker.trim()
        ? req.body.assignedWorker.trim().slice(0, 120)
        : null;
    const resolutionNotes =
      typeof req.body?.resolutionNotes === 'string' && req.body.resolutionNotes.trim()
        ? req.body.resolutionNotes.trim().slice(0, 800)
        : null;

    const updated = await updateComplaintRecord(id, {
      status,
      assignedWorker,
      resolutionNotes,
      resolvedAt: status === 'resolved' ? new Date() : null,
    });

    if (!updated) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    const statusLabels: Record<string, { en: string; kn: string }> = {
      pending: { en: 'Pending', kn: 'ಬಾಕಿ ಇದೆ' },
      in_progress: { en: 'In Progress', kn: 'ಪ್ರಗತಿಯಲ್ಲಿದೆ' },
      resolved: { en: 'Resolved', kn: 'ಪರಿಹಾರವಾಗಿದೆ' },
    };

    const label = statusLabels[status] || statusLabels.pending;
    const notif = await createNotificationRecord({
      userId: updated.userId,
      village: updated.village,
      type: 'complaint_status',
      titleEn: `Complaint ${updated.complaintCode}: ${label.en}`,
      titleKn: `ದೂರು ${updated.complaintCode}: ${label.kn}`,
      messageEn: resolutionNotes
        ? `${resolutionNotes}${assignedWorker ? ` (Worker: ${assignedWorker})` : ''}`
        : `Status updated to ${label.en}${assignedWorker ? ` · Assigned to ${assignedWorker}` : ''}.`,
      messageKn: resolutionNotes
        ? `${resolutionNotes}${assignedWorker ? ` (ಸಿಬ್ಬಂದಿ: ${assignedWorker})` : ''}`
        : `ದೂರಿನ ಸ್ಥಿತಿ "${label.kn}" ಎಂದು ನವೀಕರಿಸಲಾಗಿದೆ${assignedWorker ? ` · ಸಿಬ್ಬಂದಿ: ${assignedWorker}` : ''}.`,
      relatedCode: updated.complaintCode,
    });

    broadcastEvent('complaint:updated', updated);
    broadcastEvent('notification:new', notif);

    res.json({ complaint: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update complaint.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/complaints/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid complaint ID.' });
    }

    const existing = await getComplaintById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    if (!canDeleteComplaint(req.authUser, existing)) {
      return res.status(403).json({ error: 'You can only delete reports that you submitted.' });
    }

    const deleted = await deleteComplaintRecord(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    broadcastEvent('complaint:deleted', {
      id: deleted.id,
      complaintCode: deleted.complaintCode,
    });

    res.json({ ok: true, id: deleted.id, complaintCode: deleted.complaintCode });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to delete complaint.';
    res.status(500).json({ error: message });
  }
});

// --- VEHICLES & LIVE GPS TRACKING ROUTES ---

app.get('/api/vehicles', async (_req, res) => {
  try {
    await ensureSeedData();
    const list = await listVehiclesWithSchedules();
    const formatted = list.map((v) => ({
      ...v,
      waypoints: parseRouteWaypoints(v.routeWaypointsJson),
    }));
    res.json({ vehicles: formatted });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load vehicles.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/vehicles', requireAdmin, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const vehicleNumber = String(req.body?.vehicleNumber ?? '').trim();
    const name = String(req.body?.name ?? '').trim();
    const driverName = String(req.body?.driverName ?? '').trim();
    const driverMobile = String(req.body?.driverMobile ?? '').trim();
    const driverPin = String(req.body?.driverPin ?? '4321').trim();
    const routeName = String(req.body?.routeName ?? '').trim();

    if (vehicleNumber.length < 4 || name.length < 2 || driverName.length < 2 || routeName.length < 2) {
      return res.status(400).json({ error: 'All vehicle and driver details are required.' });
    }
    if (!isValidIndianMobile(driverMobile)) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit driver mobile number.' });
    }
    if (driverPin.length < 4) {
      return res.status(400).json({ error: 'Driver PIN must be at least 4 digits.' });
    }

    const defaultWaypoints = [
      {
        name: 'Gram Panchayat Yard',
        nameKn: 'ಗ್ರಾಮ ಪಂಚಾಯತಿ ಆವರಣ',
        lat: 15.8497,
        lng: 74.4977,
        scheduledTime: '07:00 AM',
      },
    ];

    const created = await createVehicleRecord({
      vehicleNumber,
      name,
      driverName,
      driverMobile,
      driverPin,
      routeName,
      waypoints: defaultWaypoints,
    });

    broadcastEvent('vehicle:updated', {
      ...created,
      waypoints: defaultWaypoints,
      schedules: [],
    });

    res.status(201).json({ vehicle: created });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to register vehicle.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/vehicles/:id/location', requireDriverOrAdmin, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid vehicle ID.' });
    }

    const existing = await getVehicleById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Vehicle not found.' });
    }

    const isTrackingActive = Boolean(req.body?.isTrackingActive);
    const trackingSource =
      req.body?.trackingSource === 'device_gps' || req.body?.trackingSource === 'driver_checkin'
        ? req.body.trackingSource
        : isTrackingActive
        ? 'device_gps'
        : 'none';

    let status: VehicleStatus = existing.status as VehicleStatus;
    if (
      typeof req.body?.status === 'string' &&
      ALLOWED_VEHICLE_STATUSES.includes(req.body.status as VehicleStatus)
    ) {
      status = req.body.status as VehicleStatus;
    }

    let currentLat = existing.currentLat;
    let currentLng = existing.currentLng;
    let speedKmh = existing.speedKmh;
    let heading = existing.heading;
    let accuracyMeters = existing.accuracyMeters;
    let lastGpsUpdateAt = existing.lastGpsUpdateAt;

    if (isTrackingActive) {
      const lat = Number(req.body?.latitude);
      const lng = Number(req.body?.longitude);
      if (!isValidCoordinate(lat, lng)) {
        return res.status(400).json({ error: 'Valid live GPS coordinates are required while tracking is active.' });
      }
      currentLat = lat;
      currentLng = lng;
      speedKmh =
        typeof req.body?.speedKmh === 'number' && Number.isFinite(req.body.speedKmh)
          ? Math.max(0, Number(req.body.speedKmh.toFixed(1)))
          : null;
      heading =
        typeof req.body?.heading === 'number' && Number.isFinite(req.body.heading)
          ? req.body.heading
          : null;
      accuracyMeters =
        typeof req.body?.accuracyMeters === 'number' && Number.isFinite(req.body.accuracyMeters)
          ? Math.round(req.body.accuracyMeters)
          : null;
      lastGpsUpdateAt = new Date();
    }

    // Check proximity to scheduled stops for automatic approaching alerts
    const allSchedules = await listSchedules();
    const vehicleSchedules = allSchedules.filter((s) => s.vehicleId === id);
    let nearestStop = vehicleSchedules[0] ?? null;
    let minDistanceKm = Infinity;

    if (isTrackingActive && currentLat !== null && currentLng !== null) {
      for (const stop of vehicleSchedules) {
        const d = calculateDistanceKm(currentLat, currentLng, stop.targetLat, stop.targetLng);
        if (d < minDistanceKm) {
          minDistanceKm = d;
          nearestStop = stop;
        }
      }
      if (!req.body?.status && Number.isFinite(minDistanceKm)) {
        status = deriveProximityStatus(minDistanceKm, status);
      }
    }

    const updated = await updateVehicleLocationRecord(id, {
      isTrackingActive,
      trackingSource: isTrackingActive ? trackingSource : 'none',
      status,
      currentLat,
      currentLng,
      speedKmh,
      heading,
      accuracyMeters,
      lastGpsUpdateAt,
    });

    if (!updated) {
      return res.status(404).json({ error: 'Vehicle not found.' });
    }

    const payload = {
      ...updated,
      waypoints: parseRouteWaypoints(updated.routeWaypointsJson),
      schedules: vehicleSchedules,
    };

    broadcastEvent('vehicle:location', payload);

    // Trigger approaching village notification with 3-minute per-vehicle cooldown
    if (
      nearestStop &&
      shouldNotifyApproaching(isTrackingActive, minDistanceKm, status)
    ) {
      const alertKey = `${id}:${nearestStop.village}:${status}`;
      const now = Date.now();
      const lastSent = lastApproachingAlertByVehicle[alertKey] ?? 0;
      if (now - lastSent > 180_000) {
        lastApproachingAlertByVehicle[alertKey] = now;
        const notif = await createNotificationRecord({
          userId: null,
          village: nearestStop.village,
          type: 'vehicle_approaching',
          titleEn: `${updated.name} is ${status === 'arrived' ? 'Arrived' : 'Approaching'} ${nearestStop.village}`,
          titleKn: `${updated.name} ವಾಹನ ${nearestStop.village} ಹತ್ತಿರ ${status === 'arrived' ? 'ತಲುಪಿದೆ' : 'ಬರುತ್ತಿದೆ'}`,
          messageEn: `Vehicle ${updated.vehicleNumber} is near ${nearestStop.areaName}. Keep wet and dry waste ready.`,
          messageKn: `ವಾಹನ ${updated.vehicleNumber} (${nearestStop.areaNameKn}) ಹತ್ತಿರವಿದೆ. ಹಸಿ ಮತ್ತು ಒಣ ಕಸವನ್ನು ಸಿದ್ಧವಾಗಿಡಿ.`,
          relatedCode: updated.vehicleNumber,
        });
        broadcastEvent('notification:new', notif);
      }
    }

    res.json({ vehicle: payload });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update live GPS location.';
    res.status(500).json({ error: message });
  }
});

// --- SCHEDULES ROUTES ---

app.get('/api/schedules', async (_req, res) => {
  try {
    await ensureSeedData();
    const list = await listSchedules();
    res.json({ schedules: list });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load schedules.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/schedules', requireAdmin, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const vehicleId = Number(req.body?.vehicleId);
    const village = String(req.body?.village ?? '').trim();
    const areaName = String(req.body?.areaName ?? '').trim();
    const areaNameKn = String(req.body?.areaNameKn ?? areaName).trim();
    const scheduledTime = String(req.body?.scheduledTime ?? '').trim();
    const daysOfWeek = String(req.body?.daysOfWeek ?? 'Mon - Sat').trim();
    const stopOrder = Math.max(1, Number(req.body?.stopOrder) || 1);
    const targetLat = Number(req.body?.targetLat);
    const targetLng = Number(req.body?.targetLng);

    if (!Number.isInteger(vehicleId) || vehicleId <= 0) {
      return res.status(400).json({ error: 'Select a valid garbage vehicle.' });
    }
    if (!village || !areaName || !scheduledTime) {
      return res.status(400).json({ error: 'Village, stop area name, and scheduled time are required.' });
    }
    if (!isValidCoordinate(targetLat, targetLng)) {
      return res.status(400).json({ error: 'Valid GPS coordinates are required for the collection stop.' });
    }

    const created = await createScheduleRecord({
      vehicleId,
      village,
      areaName,
      areaNameKn,
      scheduledTime,
      daysOfWeek,
      stopOrder,
      targetLat,
      targetLng,
    });

    broadcastEvent('schedule:created', created);
    res.status(201).json({ schedule: created });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to add collection schedule.';
    res.status(500).json({ error: message });
  }
});

// --- NOTIFICATIONS ROUTES ---

app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    const user = req.authUser!;
    const rows = await listNotificationsForUser(user.id, user.village, user.role);
    res.json({ notifications: rows });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load notifications.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/notifications/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeedData();
    await markNotificationsRead(req.authUser!.id);
    res.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update notifications.';
    res.status(500).json({ error: message });
  }
});

// --- VITE DEV / STATIC SERVING ---

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`GramSeva server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

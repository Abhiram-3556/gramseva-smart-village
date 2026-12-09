import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDistanceKm,
  canDeleteComplaint,
  deriveProximityStatus,
  estimateLiveEtaMinutes,
  generateComplaintCode,
  isSafePhotoUrl,
  isValidIndianMobile,
  shouldNotifyApproaching,
  sortSchedulesChronologically,
  summarizeComplaintStats,
  validateComplaintInput,
} from './gramseva';
import { translations } from '../i18n/translations';

test('generateComplaintCode produces properly formatted unique IDs', () => {
  const code = generateComplaintCode(2026, '7A9F');
  assert.equal(code, 'GS-2026-7A9F');
  const autoCode = generateComplaintCode(2026);
  assert.match(autoCode, /^GS-2026-\d{4}$/);
});

test('validateComplaintInput rejects missing description, invalid category, and unsafe URLs', () => {
  const validResult = validateComplaintInput({
    category: 'damaged_roads',
    description: 'Deep pothole near Hosahalli primary school entrance.',
    village: 'Hosahalli',
    latitude: 15.8497,
    longitude: 74.4977,
    photoUrl: '/src/assets/images/complaint_road_sample_1796663997574.jpg',
  });
  assert.equal(validResult.valid, true);

  const customKannadaVillage = validateComplaintInput({
    category: 'water',
    description: 'Water pipeline broken near main crossroad in our village.',
    village: 'ಹಾವೇರಿ ಗ್ರಾಮ',
    latitude: 14.7951,
    longitude: 75.3991,
  });
  assert.equal(customKannadaVillage.valid, true);

  const badCategory = validateComplaintInput({
    category: 'invalid_cat',
    description: 'Deep pothole near Hosahalli primary school entrance.',
    village: 'Hosahalli',
    latitude: 15.8497,
    longitude: 74.4977,
  });
  assert.equal(badCategory.valid, false);

  const shortDesc = validateComplaintInput({
    category: 'water',
    description: 'Leak',
    village: 'Hosahalli',
    latitude: 15.8497,
    longitude: 74.4977,
  });
  assert.equal(shortDesc.valid, false);

  assert.equal(isSafePhotoUrl('javascript:alert(1)'), false);
  assert.equal(isSafePhotoUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafePhotoUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
});

test('Indian mobile validation enforces 10-digit numbers starting with 6-9', () => {
  assert.equal(isValidIndianMobile('9845012345'), true);
  assert.equal(isValidIndianMobile('98450 12345'), true);
  assert.equal(isValidIndianMobile('1234567890'), false);
  assert.equal(isValidIndianMobile('98450'), false);
});

test('Haversine distance, live ETA, and proximity status calculations are accurate', () => {
  const zeroDist = calculateDistanceKm(15.8497, 74.4977, 15.8497, 74.4977);
  assert.equal(zeroDist, 0);

  const shortDist = calculateDistanceKm(15.8497, 74.4977, 15.854, 74.4977);
  assert.ok(shortDist > 0.4 && shortDist < 0.55);
  assert.equal(deriveProximityStatus(shortDist, 'on_the_way'), 'nearby');
  assert.equal(shouldNotifyApproaching(true, shortDist, 'nearby'), true);
  assert.equal(shouldNotifyApproaching(false, shortDist, 'nearby'), false);

  assert.equal(deriveProximityStatus(0.08, 'nearby'), 'arrived');
  assert.equal(deriveProximityStatus(0.08, 'completed'), 'completed');
  assert.equal(estimateLiveEtaMinutes(3.6, 18), 12);
  assert.equal(estimateLiveEtaMinutes(0.05, 18), 0);
});

test('summarizeComplaintStats aggregates status counts accurately', () => {
  const stats = summarizeComplaintStats([
    { status: 'pending' },
    { status: 'pending' },
    { status: 'in_progress' },
    { status: 'resolved' },
    { status: 'resolved' },
    { status: 'resolved' },
  ]);
  assert.deepEqual(stats, { total: 6, pending: 2, inProgress: 1, resolved: 3 });
});

test('sortSchedulesChronologically orders morning and afternoon times cleanly', () => {
  const sorted = sortSchedulesChronologically([
    { scheduledTime: '08:40 AM', stopOrder: 2 },
    { scheduledTime: '07:25 AM', stopOrder: 1 },
    { scheduledTime: '07:55 AM', stopOrder: 2 },
    { scheduledTime: '08:00 AM', stopOrder: 1 },
  ]);
  assert.deepEqual(
    sorted.map((s) => s.scheduledTime),
    ['07:25 AM', '07:55 AM', '08:00 AM', '08:40 AM']
  );
});

test('English and Kannada translation dictionaries have 100% matching keys', () => {
  const enKeys = Object.keys(translations.en).sort();
  const knKeys = Object.keys(translations.kn).sort();
  assert.deepEqual(enKeys, knKeys);
  assert.deepEqual(
    Object.keys(translations.en.categories).sort(),
    Object.keys(translations.kn.categories).sort()
  );
  assert.deepEqual(
    Object.keys(translations.en.complaintStatuses).sort(),
    Object.keys(translations.kn.complaintStatuses).sort()
  );
  assert.deepEqual(
    Object.keys(translations.en.vehicleStatuses).sort(),
    Object.keys(translations.kn.vehicleStatuses).sort()
  );
});

test('canDeleteComplaint allows only the original reporter or an admin', () => {
  const complaint = { userId: 42 };
  assert.equal(canDeleteComplaint({ id: 42, role: 'villager' }, complaint), true);
  assert.equal(canDeleteComplaint({ id: 99, role: 'admin' }, complaint), true);
  assert.equal(canDeleteComplaint({ id: 7, role: 'villager' }, complaint), false);
  assert.equal(canDeleteComplaint({ id: 7, role: 'driver' }, complaint), false);
  assert.equal(canDeleteComplaint(null, complaint), false);
});

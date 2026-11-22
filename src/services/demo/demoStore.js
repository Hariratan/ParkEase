import { parkingLocations, buildings } from '../../data/parkingDataset';
import { DEMO_ACCOUNTS } from '../../lib/config';
import { readJSON, writeJSON, removeKey } from '../../lib/storage';

/**
 * PREVIEW MODE STORE
 * -------------------------------------------------------------------------
 * This module powers the interface when no Supabase project is configured
 * (no VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY). It is a local,
 * browser-only data store so the app can be reviewed before the database is
 * connected. It is NOT the production data path.
 *
 * Preview passwords are never stored in plain text: they are hashed with
 * PBKDF2-SHA256 (150k iterations) through the Web Crypto API. This protects a
 * shared laptop from a casual look at localStorage; it is still not a
 * substitute for Supabase Auth, which the real app uses.
 */

const STORAGE_KEY = 'demo-state-v2';
const SCHEMA_VERSION = 2;
const PBKDF2_ITERATIONS = 150000;

const clone = (value) => JSON.parse(JSON.stringify(value));

// PBKDF2-SHA256 hash of the demo password "ParkEase@123" with this fixed salt.
// Pre-computed so the seeded state stays synchronous; the salt is public.
const DEMO_SALT = 'c38441a80133d4fde26aefcb90afe664';
const DEMO_HASH = '507b3a87e20135f9d92d1e61b1c3590f0bbb52b7db526cac7686a435d838c195';

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex) {
  return new Uint8Array(hex.match(/.{1,2}/g)?.map((byte) => parseInt(byte, 16)) || []);
}

async function hashPassword(password, saltHex) {
  if (!globalThis.crypto?.subtle) {
    // Very old browsers: refuse rather than fall back to plain text.
    throw new Error('This browser cannot sign in to preview mode. Use a current browser or connect Supabase.');
  }
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: hexToBytes(saltHex), iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

function buildSeedState() {
  const now = new Date().toISOString();
  return {
    version: SCHEMA_VERSION,
    users: [
      {
        id: 'demo-student-001',
        email: DEMO_ACCOUNTS.student.email,
        passwordHash: DEMO_HASH,
        passwordSalt: DEMO_SALT,
        profile: {
          id: 'demo-student-001',
          full_name: 'Riya Verma',
          email: DEMO_ACCOUNTS.student.email,
          registration_number: '12400123',
          vehicle_preference: 'two-wheeler',
          role: 'student',
          created_at: now,
        },
      },
      {
        id: 'demo-admin-001',
        email: DEMO_ACCOUNTS.admin.email,
        passwordHash: DEMO_HASH,
        passwordSalt: DEMO_SALT,
        profile: {
          id: 'demo-admin-001',
          full_name: 'Priya Nair',
          email: DEMO_ACCOUNTS.admin.email,
          registration_number: null,
          vehicle_preference: 'four-wheeler',
          role: 'admin',
          created_at: now,
        },
      },
    ],
    sessionUserId: null,
    locations: clone(parkingLocations),
    buildings: clone(buildings),
    feedback: [
      {
        id: 'sample-feedback-1',
        user_id: 'demo-student-001',
        author_name: 'Riya Verma',
        author_email: DEMO_ACCOUNTS.student.email,
        parking_location_id: 'day-06',
        parking_label: 'Day parking P-15B — Near Block 25',
        category: 'problem',
        subject: 'Two-wheeler row was full near Block 25',
        message:
          'Sample submission for preview. The two-wheeler row behind Block 25 was full at 10:15 and the next nearest area meant walking back across the road. Could the status be updated more often?',
        status: 'new',
        contact_ok: true,
        created_at: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
        is_sample: true,
      },
      {
        id: 'sample-feedback-2',
        user_id: 'demo-student-001',
        author_name: 'Riya Verma',
        author_email: DEMO_ACCOUNTS.student.email,
        parking_location_id: null,
        parking_label: null,
        category: 'suggestion',
        subject: 'Add shaded parking markers on the map',
        message:
          'Sample submission for preview. A small icon for covered or shaded parking would help during the summer months.',
        status: 'in_review',
        contact_ok: false,
        created_at: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
        is_sample: true,
      },
    ],
    activity: [],
  };
}

let state = null;

function load() {
  if (state) return state;
  const stored = readJSON(STORAGE_KEY, null);
  if (stored && stored.version === SCHEMA_VERSION && Array.isArray(stored.locations)) {
    state = stored;
  } else {
    state = buildSeedState();
    writeJSON(STORAGE_KEY, state);
  }
  return state;
}

function persist() {
  writeJSON(STORAGE_KEY, state);
}

function nextId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function resetDemoState() {
  removeKey(STORAGE_KEY);
  state = null;
  load();
}

export function getBuildings() {
  return clone(load().buildings);
}

export function listLocations({ includeUnpublished = false } = {}) {
  const locations = load().locations.map(clone);
  return includeUnpublished ? locations : locations.filter((item) => item.isPublished !== false);
}

export function getLocation(id) {
  const found = load().locations.find((item) => item.id === id || item.code === id);
  return found ? clone(found) : null;
}

export function createLocation(payload) {
  const store = load();
  const id = nextId('loc');
  const record = {
    id,
    code: payload.code,
    parkingCode: payload.parkingCode || payload.code,
    name: payload.name,
    category: payload.category,
    categoryLabel: payload.category,
    location: payload.location,
    primaryBuildingCode: payload.primaryBuildingCode || null,
    servesBuildingCodes: payload.servesBuildingCodes || [],
    vehicleTypes: payload.vehicleTypes || [],
    accessScope: payload.accessScope || 'restricted',
    rules: payload.rules || '',
    timings: payload.timings || '',
    authorisedUsers: payload.authorisedUsers || '',
    specialConditions: payload.specialConditions || '',
    latitude: payload.latitude ?? null,
    longitude: payload.longitude ?? null,
    coordinatesVerified: Boolean(payload.coordinatesVerified),
    isPublished: payload.isPublished !== false,
    availability: {
      status: 'unknown',
      note: 'Added by an administrator. No status recorded yet.',
      source: 'manual',
      updatedAt: new Date().toISOString(),
    },
    sourcePage: payload.sourcePage || '',
    sourceNote: payload.sourceNote || '',
    updatedAt: new Date().toISOString(),
  };
  store.locations = [record, ...store.locations];
  persist();
  return clone(record);
}

export function updateLocation(id, payload) {
  const store = load();
  const index = store.locations.findIndex((item) => item.id === id);
  if (index === -1) throw new Error('That parking area no longer exists.');
  const current = store.locations[index];
  const updated = {
    ...current,
    ...payload,
    id: current.id,
    availability: current.availability,
    updatedAt: new Date().toISOString(),
  };
  store.locations[index] = updated;
  persist();
  return clone(updated);
}

export function deleteLocation(id) {
  const store = load();
  store.locations = store.locations.filter((item) => item.id !== id);
  persist();
}

export function setAvailability(id, { status, note = '' }) {
  const store = load();
  const location = store.locations.find((item) => item.id === id);
  if (!location) throw new Error('That parking area no longer exists.');
  location.availability = {
    status,
    note,
    source: 'manual',
    updatedAt: new Date().toISOString(),
  };
  location.updatedAt = new Date().toISOString();
  persist();
  return clone(location);
}

export function listFeedback() {
  return clone(load().feedback).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

export function createFeedback(payload, profile) {
  const store = load();
  const record = {
    id: nextId('feedback'),
    user_id: profile?.id || null,
    author_name: profile?.full_name || payload.author_name || 'ParkEase user',
    author_email: profile?.email || payload.author_email || '',
    parking_location_id: payload.parkingLocationId || null,
    parking_label: payload.parkingLabel || null,
    category: payload.category,
    subject: payload.subject,
    message: payload.message,
    status: 'new',
    contact_ok: Boolean(payload.contactOk),
    created_at: new Date().toISOString(),
    is_sample: false,
  };
  store.feedback = [record, ...store.feedback];
  persist();
  return clone(record);
}

export function updateFeedbackStatus(id, status) {
  const store = load();
  const item = store.feedback.find((entry) => entry.id === id);
  if (!item) throw new Error('That feedback item no longer exists.');
  item.status = status;
  item.is_sample = false;
  persist();
  return clone(item);
}

/* ----------------------------- preview auth ----------------------------- */

function publicUser(user) {
  if (!user) return null;
  return { id: user.id, email: user.email, ...user.profile };
}

export function getSessionUser() {
  const store = load();
  if (!store.sessionUserId) return null;
  const user = store.users.find((item) => item.id === store.sessionUserId);
  return user ? publicUser(user) : null;
}

export async function signIn({ email, password }) {
  const store = load();
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = store.users.find((item) => item.email.toLowerCase() === normalizedEmail);
  const candidate = user ? await hashPassword(String(password), user.passwordSalt) : null;
  if (!user || candidate !== user.passwordHash) {
    throw new Error('Email or password is incorrect.');
  }
  store.sessionUserId = user.id;
  persist();
  return publicUser(user);
}

export async function signUp({ email, password, fullName, registrationNumber, vehiclePreference }) {
  const store = load();
  const normalizedEmail = String(email).trim().toLowerCase();
  if (store.users.some((item) => item.email.toLowerCase() === normalizedEmail)) {
    throw new Error('An account with this email already exists. Try signing in instead.');
  }
  const passwordSalt = bytesToHex(globalThis.crypto.getRandomValues(new Uint8Array(16)));
  const passwordHash = await hashPassword(String(password), passwordSalt);
  const user = {
    id: nextId('demo-user'),
    email: normalizedEmail,
    passwordHash,
    passwordSalt,
    profile: {
      id: nextId('demo-user'),
      full_name: fullName,
      email: normalizedEmail,
      registration_number: registrationNumber || null,
      vehicle_preference: vehiclePreference || 'two-wheeler',
      role: 'student',
      created_at: new Date().toISOString(),
    },
  };
  user.profile.id = user.id;
  store.users = [...store.users, user];
  store.sessionUserId = user.id;
  persist();
  return publicUser(user);
}

export function signOut() {
  const store = load();
  store.sessionUserId = null;
  persist();
}

export function updateProfile(id, payload) {
  const store = load();
  const user = store.users.find((item) => item.id === id);
  if (!user) throw new Error('Your preview account could not be found. Sign in again.');
  user.profile = { ...user.profile, ...payload, role: user.profile.role, id: user.id };
  persist();
  return publicUser(user);
}

export function getStats() {
  const locations = load().locations;
  return {
    total: locations.length,
    published: locations.filter((item) => item.isPublished !== false).length,
    verifiedCoordinates: locations.filter((item) => item.coordinatesVerified).length,
    availability: locations.reduce(
      (acc, item) => {
        const status = item.availability?.status || 'unknown';
        acc[status] = (acc[status] || 0) + 1;
        return acc;
      },
      { available: 0, occupied: 0, unknown: 0, unverified: 0 },
    ),
    feedbackNew: load().feedback.filter((item) => item.status === 'new').length,
    feedbackTotal: load().feedback.length,
  };
}

/**
 * Application-wide configuration.
 *
 * Only PUBLIC client values are read here. Secret keys (service_role) must
 * never appear in the frontend bundle.
 */
const env = import.meta.env;

export const supabaseUrl = (env.VITE_SUPABASE_URL || '').trim();
export const supabasePublishableKey = (
  env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

/**
 * When the two public values are present the app runs against Supabase.
 * Without them it starts in clearly-labelled preview mode with the bundled
 * brochure dataset, so the interface can be reviewed before the database is
 * connected.
 */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

const parsedLat = Number.parseFloat(env.VITE_CAMPUS_CENTER_LAT);
const parsedLng = Number.parseFloat(env.VITE_CAMPUS_CENTER_LNG);
const parsedZoom = Number.parseInt(env.VITE_CAMPUS_MAP_ZOOM, 10);

/**
 * Approximate map centre used only until verified parking coordinates exist.
 * This is not an official campus coordinate and is labelled as approximate in
 * the interface. Administrators can set real coordinates per parking area.
 */
export const campusMapConfig = {
  center: {
    lat: Number.isFinite(parsedLat) ? parsedLat : 31.253,
    lng: Number.isFinite(parsedLng) ? parsedLng : 75.703,
  },
  zoom: Number.isFinite(parsedZoom) ? parsedZoom : 15,
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  tileUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
};

export const appInfo = {
  name: 'ParkEase',
  projectId: 'P07',
  projectTitle: 'Where Did I Park?',
  tagline: 'Find the right campus parking area before you leave your room.',
  university: 'Lovely Professional University',
  address: 'Phagwara, Punjab',
  course: 'INT335 — Design Thinking',
  session: '2025–2029',
  section: 'K2P25PS',
  facultyMentor: 'Dr. Anuj Sharma',
  portfolioUrl: 'https://hariratan.netlify.app/',
  teamLead: {
    name: 'Hari Ratan Kumar',
    registrationNumber: '12509973',
    role: 'Team Lead & Web Builder',
  },
  sourceNote:
    'Parking records are transcribed from the LPU Division of Security and Safety brochure (Chapter 4: Traffic and Parking Management Within Campus, recompiled 2021). Capacities, live occupancy and coordinates are not published there and are not invented here.',
};

export const DEMO_ACCOUNTS = {
  student: { email: 'student@parkease.demo', password: 'ParkEase@123' },
  admin: { email: 'admin@parkease.demo', password: 'ParkEase@123' },
};

export const STALE_AFTER_HOURS = 24;

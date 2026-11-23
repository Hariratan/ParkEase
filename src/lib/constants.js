export const ROUTES = {
  home: '/',
  login: '/login',
  register: '/register',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  dashboard: '/app',
  find: '/app/find',
  map: '/app/map',
  parking: (id = ':id') => `/app/parking/${id}`,
  booking: (id = ':id') => `/app/parking/${id}/book`,
  bookings: '/app/bookings',
  notifications: '/app/notifications',
  profile: '/app/profile',
  feedback: '/app/feedback',
  admin: '/admin',
  adminParking: '/admin/parking',
  adminParkingNew: '/admin/parking/new',
  adminParkingEdit: (id = ':id') => `/admin/parking/${id}/edit`,
  adminAvailability: '/admin/availability',
  adminFeedback: '/admin/feedback',
  adminBookings: '/admin/bookings',
  adminBookingSettings: '/admin/booking-settings',
};

export const VEHICLE_TYPES = [
  {
    value: 'two-wheeler',
    label: 'Two-wheeler',
    short: '2W',
    description: 'Scooters, motorcycles and mopeds',
  },
  {
    value: 'four-wheeler',
    label: 'Four-wheeler',
    short: '4W',
    description: 'Cars, SUVs and vans',
  },
  {
    value: 'bicycle',
    label: 'Bicycle',
    short: 'Cycle',
    description: 'Not listed in the parking source',
  },
];

export const VEHICLE_LABELS = VEHICLE_TYPES.reduce((acc, item) => {
  acc[item.value] = item.label;
  return acc;
}, {});

VEHICLE_LABELS['ambulance'] = 'Ambulance';
VEHICLE_LABELS['not-specified'] = 'Not specified in source';

export const PARKING_CATEGORIES = [
  { value: 'day', label: 'Day parking', tone: 'info' },
  { value: 'hostel', label: 'Hostel parking', tone: 'neutral' },
  { value: 'designated', label: 'Designated', tone: 'warning' },
  { value: 'reserved', label: 'Reserved', tone: 'danger' },
  { value: 'vip', label: 'VIP', tone: 'accent' },
  { value: 'supplementary', label: 'Supplementary route parking', tone: 'neutral' },
];

export const CATEGORY_MAP = PARKING_CATEGORIES.reduce((acc, item) => {
  acc[item.value] = item;
  return acc;
}, {});

export const ACCESS_SCOPES = [
  {
    value: 'students',
    label: 'Open to students',
    description: 'Day scholars / hostel students may use this area',
    tone: 'success',
  },
  {
    value: 'staff',
    label: 'Staff and faculty',
    description: 'Reserved for staff and faculty',
    tone: 'info',
  },
  {
    value: 'residents',
    label: 'Hostel residents',
    description: 'Hostel students, wardens and mess staff',
    tone: 'neutral',
  },
  {
    value: 'visitors',
    label: 'Visitors and guests',
    description: 'Parents, guardians and event visitors',
    tone: 'neutral',
  },
  {
    value: 'vendors',
    label: 'Vendors only',
    description: 'Authorised vendors and kiosk operators',
    tone: 'warning',
  },
  {
    value: 'mixed',
    label: 'Mixed access',
    description: 'Several groups share the area under stated rules',
    tone: 'info',
  },
  {
    value: 'restricted',
    label: 'Restricted',
    description: 'Official, VIP, ambulance or named-person parking only',
    tone: 'danger',
  },
];

export const ACCESS_MAP = ACCESS_SCOPES.reduce((acc, item) => {
  acc[item.value] = item;
  return acc;
}, {});

export const AVAILABILITY_STATUSES = [
  {
    value: 'available',
    label: 'Available',
    description: 'Spaces were recorded as free by an administrator',
    tone: 'success',
  },
  {
    value: 'occupied',
    label: 'Occupied',
    description: 'The area was recorded as full by an administrator',
    tone: 'danger',
  },
  {
    value: 'unknown',
    label: 'Availability unknown',
    description: 'No current record for this area',
    tone: 'neutral',
  },
  {
    value: 'unverified',
    label: 'Unverified',
    description: 'Only a source record exists; nobody has confirmed the current state',
    tone: 'warning',
  },
];

export const AVAILABILITY_MAP = AVAILABILITY_STATUSES.reduce((acc, item) => {
  acc[item.value] = item;
  return acc;
}, {});

export const FEEDBACK_CATEGORIES = [
  { value: 'experience', label: 'Parking experience' },
  { value: 'problem', label: 'Problem encountered' },
  { value: 'suggestion', label: 'Suggestion' },
  { value: 'general', label: 'General feedback' },
];

export const FEEDBACK_STATUSES = [
  { value: 'new', label: 'New' },
  { value: 'in_review', label: 'In review' },
  { value: 'resolved', label: 'Resolved' },
];

export const ZONE_LABELS = {
  'blocks-1-14': 'Blocks 1–14 cluster',
  'blocks-15-28': 'Blocks 15–28 cluster',
  'blocks-29-38': 'Blocks 29–38 cluster',
  'blocks-39-42': 'Blocks 39–42 cluster',
  'blocks-55-58': 'Blocks 55–58 cluster',
  'girls-hostel-area': 'Girls hostel area',
  'boys-hostel-area': 'Boys hostel area',
  landmarks: 'Campus landmarks',
};

export const BUILDING_KIND_LABELS = {
  academic: 'Academic block',
  hostel: 'Hostel',
  landmark: 'Landmark',
};

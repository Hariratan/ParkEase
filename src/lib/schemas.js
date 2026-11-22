import { z } from 'zod';

/**
 * Shared schemas. They are used for immediate form feedback and again in the
 * service layer before a request leaves the browser. They mirror, but do not
 * replace, the authoritative checks inside the Postgres functions
 * (supabase/migrations/0006_security_hardening.sql).
 */

export const VEHICLE_VALUES = ['two-wheeler', 'four-wheeler', 'bicycle', 'ambulance', 'not-specified'];
export const CATEGORY_VALUES = ['vip', 'reserved', 'designated', 'day', 'hostel', 'supplementary'];
export const ACCESS_VALUES = ['students', 'staff', 'residents', 'visitors', 'vendors', 'mixed', 'restricted'];
export const AVAILABILITY_VALUES = ['available', 'occupied', 'unknown', 'unverified'];
export const FEEDBACK_CATEGORY_VALUES = ['experience', 'problem', 'suggestion', 'general'];
export const FEEDBACK_STATUS_VALUES = ['new', 'in_review', 'resolved'];

const nameText = z
  .string()
  .trim()
  .min(2, 'Enter your full name (at least 2 characters).')
  .max(80, 'Keep your name under 80 characters.')
  .refine((value) => !/[<>]/.test(value), 'The name contains characters that are not allowed.');

const emailField = z.email('Enter a valid email address.').max(200, 'That email address is too long.');

const passwordField = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(72, 'Keep the password under 72 characters.')
  .regex(/[A-Za-z]/, 'Include at least one letter.')
  .regex(/[0-9]/, 'Include at least one number.');

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Enter your password.').max(200, 'That password is too long.'),
});

export const registerSchema = z
  .object({
    fullName: nameText,
    email: emailField,
    registrationNumber: z
      .string()
      .trim()
      .max(12, 'Registration numbers are at most 12 digits.')
      .refine((value) => value === '' || /^[0-9]{6,12}$/.test(value), 'Use 6–12 digits.')
      .optional()
      .default(''),
    vehiclePreference: z.enum(['two-wheeler', 'four-wheeler', 'bicycle'], 'Choose your usual vehicle.'),
    password: passwordField,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, 'Please confirm that parking information is advisory.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The two passwords do not match.',
  });

export const profileSchema = z.object({
  fullName: nameText,
  registrationNumber: z
    .string()
    .trim()
    .max(12)
    .refine((value) => value === '' || /^[0-9]{6,12}$/.test(value), 'Use the numeric registration number (6–12 digits).')
    .optional()
    .default(''),
  vehiclePreference: z.enum(['two-wheeler', 'four-wheeler', 'bicycle'], 'Choose your usual vehicle.'),
});

export const feedbackSchema = z
  .object({
  category: z.enum(FEEDBACK_CATEGORY_VALUES, 'Choose the kind of feedback you are sending.'),
  subject: z
    .string()
    .trim()
    .min(5, 'Add a short subject (at least 5 characters).')
    .max(100, 'Keep the subject under 100 characters.'),
  message: z
    .string()
    .trim()
    .min(20, 'Describe it in at least 20 characters.')
    .max(1000, 'Keep your message under 1000 characters.'),
  parkingLocationId: z
    .string()
    .uuid('Choose a parking area from the list.')
    .or(z.literal(''))
    .optional()
    .nullable(),
    contactOk: z.boolean().optional().default(false),
  })
  .strict();

const coordinate = z
  .union([z.string(), z.number(), z.null()])
  .optional()
  .transform((value) => {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : Number.NaN;
  });

export const parkingSchema = z
  .strictObject({
    name: z.string().trim().min(3, 'Give the area a name (at least 3 characters).').max(90, 'Keep the name under 90 characters.'),
    code: z
      .string()
      .trim()
      .min(1, 'Add the parking code.')
      .max(24, 'Keep the code under 24 characters.')
      .regex(/^[A-Za-z0-9][A-Za-z0-9 _-]*$/, 'Use letters, numbers, spaces, hyphens or underscores.'),
    parkingCode: z.string().trim().max(24).optional().default(''),
    category: z.enum(CATEGORY_VALUES, 'Choose a parking category.'),
    accessScope: z.enum(ACCESS_VALUES, 'Choose who may use this area.'),
    location: z.string().trim().min(3, 'Describe where the area is.').max(200, 'Keep the location under 200 characters.'),
    primaryBuildingCode: z.string().trim().max(16).optional().nullable(),
    servesBuildingCodes: z.array(z.string().trim().max(16)).max(200, 'Too many buildings selected.').default([]),
    vehicleTypes: z
      .array(z.enum(VEHICLE_VALUES, 'One of the selected vehicle types is not recognised.'))
      .min(1, 'Select at least one vehicle type.'),
    rules: z.string().max(2000, 'Keep the rules under 2000 characters.').optional().default(''),
    timings: z.string().max(200, 'Keep the timings under 200 characters.').optional().default(''),
    authorisedUsers: z.string().max(1000).optional().default(''),
    specialConditions: z.string().max(500).optional().default(''),
    latitude: coordinate,
    longitude: coordinate,
    coordinatesVerified: z.boolean().optional().default(false),
    isPublished: z.boolean().optional().default(true),
    sourcePage: z.string().max(20).optional().default(''),
    sourceNote: z.string().max(300).optional().default(''),
  })
  .superRefine((values, ctx) => {
    const hasLat = values.latitude !== null;
    const hasLng = values.longitude !== null;
    if (hasLat && !Number.isFinite(values.latitude)) {
      ctx.addIssue({ code: 'custom', path: ['latitude'], message: 'Latitude must be a number.' });
    }
    if (hasLng && !Number.isFinite(values.longitude)) {
      ctx.addIssue({ code: 'custom', path: ['longitude'], message: 'Longitude must be a number.' });
    }
    if (hasLat !== hasLng) {
      ctx.addIssue({ code: 'custom', path: ['latitude'], message: 'Enter both latitude and longitude, or leave both empty.' });
    }
    if (hasLat && Number.isFinite(values.latitude) && (values.latitude < -90 || values.latitude > 90)) {
      ctx.addIssue({ code: 'custom', path: ['latitude'], message: 'Latitude must be between -90 and 90.' });
    }
    if (hasLng && Number.isFinite(values.longitude) && (values.longitude < -180 || values.longitude > 180)) {
      ctx.addIssue({ code: 'custom', path: ['longitude'], message: 'Longitude must be between -180 and 180.' });
    }
    if (values.coordinatesVerified && !hasLat) {
      ctx.addIssue({
        code: 'custom',
        path: ['coordinatesVerified'],
        message: 'Verified coordinates require a latitude and longitude.',
      });
    }
  });

export const availabilitySchema = z.object({
  status: z.enum(AVAILABILITY_VALUES, 'Choose a status.'),
  note: z.string().max(240, 'Keep the note under 240 characters.').optional().default(''),
});

export const feedbackStatusSchema = z.object({
  status: z.enum(FEEDBACK_STATUS_VALUES, 'Choose a feedback status.'),
});

export const uuidSchema = z.string().uuid('That identifier is not valid.');

/**
 * Defensive parsing for URL search params: trims lengths and rejects values
 * outside the allowlists instead of passing them to the UI or the API.
 */
export const searchParamsSchema = z.object({
  q: z.string().max(80).optional().default(''),
  vehicle: z.enum([...VEHICLE_VALUES, '']).optional().default(''),
  building: z.string().max(16).regex(/^[A-Za-z0-9_]*$/).optional().default(''),
  category: z.enum([...CATEGORY_VALUES, '']).optional().default(''),
  access: z.enum([...ACCESS_VALUES, '']).optional().default(''),
  availability: z.enum([...AVAILABILITY_VALUES, '']).optional().default(''),
  sort: z.enum(['recommended', 'name', 'category', '']).optional().default(''),
});

export function parseWithSchema(schema, value) {
  const result = schema.safeParse(value);
  if (result.success) return { success: true, data: result.data, fieldErrors: {} };

  const fieldErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { success: false, data: null, fieldErrors };
}

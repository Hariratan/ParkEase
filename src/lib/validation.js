import { z } from 'zod';
import {
  availabilitySchema,
  feedbackSchema,
  loginSchema,
  parkingSchema,
  parseWithSchema,
  profileSchema,
  registerSchema,
  VEHICLE_VALUES,
} from './schemas';

/**
 * Form-level validation.
 *
 * These helpers wrap the shared Zod schemas so every page reports issues the
 * same way. They are a convenience for the user, not the security boundary:
 * the same rules are enforced again in the Postgres functions.
 */

const emailField = z.email('That does not look like a valid email address.').max(200);

export function isEmail(value = '') {
  return emailField.safeParse(String(value).trim()).success;
}

export function required(value) {
  return String(value ?? '').trim().length > 0;
}

export function validateEmailField(email) {
  if (!required(email)) return 'Enter your university email address.';
  const result = emailField.safeParse(String(email).trim());
  return result.success ? null : 'That does not look like a valid email address.';
}

export function validatePasswordField(password, { strict = true } = {}) {
  if (!required(password)) return 'Enter a password.';
  if (!strict) return null;
  if (String(password).length < 8) return 'Use at least 8 characters.';
  if (!/[A-Za-z]/.test(password)) return 'Include at least one letter.';
  if (!/[0-9]/.test(password)) return 'Include at least one number.';
  return null;
}

export function validateRegistrationNumberField(value) {
  if (!required(value)) return null;
  if (!/^[0-9]{6,12}$/.test(String(value).trim())) {
    return 'Use the numeric registration number printed on your ID card (6–12 digits).';
  }
  return null;
}

export function validateLoginForm({ email, password }) {
  const { success, fieldErrors } = parseWithSchema(loginSchema, { email, password });
  return { valid: success, errors: fieldErrors };
}

export function validateRegisterForm(values) {
  const { success, fieldErrors } = parseWithSchema(registerSchema, values);
  return { valid: success, errors: fieldErrors };
}

export function validateProfileForm(values) {
  const { success, fieldErrors } = parseWithSchema(profileSchema, values);
  return { valid: success, errors: fieldErrors };
}

export function validateFeedbackForm(values) {
  const { success, fieldErrors } = parseWithSchema(feedbackSchema, {
    contactOk: false,
    ...values,
  });
  return { valid: success, errors: fieldErrors };
}

export function validateParkingForm(values) {
  const { success, fieldErrors } = parseWithSchema(parkingSchema, {
    parkingCode: '',
    servesBuildingCodes: [],
    ...values,
  });
  return { valid: success, errors: fieldErrors };
}

export function validateAvailabilityForm(values) {
  const { success, fieldErrors } = parseWithSchema(availabilitySchema, values);
  return { valid: success, errors: fieldErrors };
}

export { VEHICLE_VALUES };

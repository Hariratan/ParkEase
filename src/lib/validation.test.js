import { describe, expect, it } from 'vitest';
import {
  validateAvailabilityForm,
  validateEmailField,
  validateFeedbackForm,
  validateLoginForm,
  validateParkingForm,
  validatePasswordField,
  validateProfileForm,
  validateRegisterForm,
} from './validation';

const baseRegister = {
  fullName: 'Hari Ratan Kumar',
  email: 'hari@lpu.co.in',
  registrationNumber: '12509973',
  vehiclePreference: 'two-wheeler',
  password: 'ParkEase123',
  confirmPassword: 'ParkEase123',
  acceptTerms: true,
};

const baseParking = {
  name: 'Day parking P-30 — Test',
  code: 'P-30',
  category: 'day',
  accessScope: 'students',
  location: 'Behind Block 1',
  vehicleTypes: ['two-wheeler'],
  latitude: '',
  longitude: '',
};

describe('validation', () => {
  it('rejects malformed emails and accepts university addresses', () => {
    expect(validateEmailField('')).toMatch(/email/i);
    expect(validateEmailField('hari@')).toMatch(/valid/i);
    expect(validateEmailField('hari@lpu.co.in')).toBeNull();
  });

  it('requires a strong enough password', () => {
    expect(validatePasswordField('short')).toMatch(/8 characters/);
    expect(validatePasswordField('onlyletters')).toMatch(/number/);
    expect(validatePasswordField('ParkEase123')).toBeNull();
  });

  it('does not apply strength rules to login passwords', () => {
    expect(validatePasswordField('abc', { strict: false })).toBeNull();
  });

  it('accepts a complete registration and rejects a mismatch', () => {
    expect(validateRegisterForm(baseRegister).valid).toBe(true);

    const mismatch = validateRegisterForm({ ...baseRegister, confirmPassword: 'Other123' });
    expect(mismatch.valid).toBe(false);
    expect(mismatch.errors.confirmPassword).toMatch(/do not match/);
  });

  it('requires the advisory checkbox on registration', () => {
    const result = validateRegisterForm({ ...baseRegister, acceptTerms: false });
    expect(result.valid).toBe(false);
    expect(result.errors.acceptTerms).toBeTruthy();
  });

  it('rejects short feedback descriptions', () => {
    const result = validateFeedbackForm({ category: 'problem', subject: 'Full', message: 'Too short' });
    expect(result.valid).toBe(false);
    expect(result.errors.message).toBeTruthy();
  });

  it('validates a login form without password rules', () => {
    expect(validateLoginForm({ email: 'a@b.co', password: 'x' }).valid).toBe(true);
    expect(validateLoginForm({ email: '', password: '' }).valid).toBe(false);
  });

  it('requires a parking name, code and vehicle type', () => {
    expect(validateParkingForm(baseParking).valid).toBe(true);

    const missing = validateParkingForm({
      ...baseParking,
      name: '',
      code: '',
      vehicleTypes: [],
      location: '',
    });
    expect(missing.valid).toBe(false);
    expect(Object.keys(missing.errors)).toEqual(
      expect.arrayContaining(['name', 'code', 'vehicleTypes', 'location']),
    );
  });

  it('rejects half-filled coordinates', () => {
    const result = validateParkingForm({ ...baseParking, latitude: '31.25' });
    expect(result.valid).toBe(false);
    expect(result.errors.latitude).toMatch(/both/i);
  });

  it('rejects out-of-range coordinates', () => {
    const result = validateParkingForm({ ...baseParking, latitude: '120', longitude: '75' });
    expect(result.valid).toBe(false);
    expect(result.errors.latitude).toBeTruthy();
  });

  it('validates profile and availability forms', () => {
    expect(validateProfileForm({ fullName: 'Riya Verma', vehiclePreference: 'two-wheeler' }).valid).toBe(true);
    expect(validateAvailabilityForm({ status: 'available', note: '' }).valid).toBe(true);
    expect(validateAvailabilityForm({ status: 'nonsense' }).valid).toBe(false);
  });
});

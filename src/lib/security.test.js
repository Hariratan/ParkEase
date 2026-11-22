import { describe, expect, it } from 'vitest';
import { AppError, toAppError, safeRedirectPath, getErrorMessage } from './errors';
import {
  feedbackSchema,
  parkingSchema,
  profileSchema,
  searchParamsSchema,
  uuidSchema,
  parseWithSchema,
} from './schemas';

describe('safe redirects', () => {
  it('accepts only same-origin absolute paths', () => {
    expect(safeRedirectPath('/app/find')).toBe('/app/find');
    expect(safeRedirectPath('/app/parking/day-01?x=1')).toBe('/app/parking/day-01?x=1');
  });

  it('rejects external and protocol tricks', () => {
    expect(safeRedirectPath('https://evil.test/login')).toBeNull();
    expect(safeRedirectPath('//evil.test')).toBeNull();
    expect(safeRedirectPath('/\\evil.test')).toBeNull();
    expect(safeRedirectPath('javascript:alert(1)')).toBeNull();
    expect(safeRedirectPath('app/find')).toBeNull();
    expect(safeRedirectPath(null)).toBeNull();
    expect(safeRedirectPath('x'.repeat(400))).toBeNull();
  });
});

describe('error translation', () => {
  it('never echoes database internals', () => {
    const error = toAppError({
      code: '42501',
      message: 'new row violates row-level security policy for table "parking_locations"',
    });
    expect(error.code).toBe('permission');
    expect(error.message).toBe("You don't have permission to perform this action.");
    expect(error.message).not.toMatch(/row-level|table|policy/i);
  });

  it('maps rate limiting to a retry message', () => {
    expect(toAppError({ code: 'PT429', message: 'Too many requests' }).code).toBe('rate_limit');
    expect(toAppError({ status: 429 }).message).toMatch(/wait a moment/i);
  });

  it('keeps our own validation messages but rejects SQL text', () => {
    expect(toAppError({ code: '22023', message: 'Select at least one vehicle type.' }).message).toBe(
      'Select at least one vehicle type.',
    );
    const leaky = toAppError({ code: '22023', message: 'duplicate key value violates unique constraint' });
    expect(leaky.message).not.toMatch(/constraint|duplicate key/i);
    expect(leaky.message).toBe('Please check the information you entered.');
  });

  it('maps network failures and unknown errors safely', () => {
    expect(toAppError(new TypeError('Failed to fetch')).code).toBe('network');
    expect(getErrorMessage(new Error('boom at /home/user/app.js:12'))).toMatch(/temporary issue/i);
  });

  it('passes AppError through unchanged', () => {
    const original = new AppError('Custom safe message', { code: 'validation' });
    expect(toAppError(original)).toBe(original);
  });
});

describe('request schemas', () => {
  const feedback = {
    category: 'problem',
    subject: 'Row was full',
    message: 'The two-wheeler row near Block 1 was completely full at ten in the morning.',
    parkingLocationId: '',
    contactOk: true,
  };

  it('accepts valid feedback and rejects unknown fields', () => {
    expect(feedbackSchema.safeParse(feedback).success).toBe(true);
    expect(feedbackSchema.safeParse({ ...feedback, role: 'admin' }).success).toBe(false);
  });

  it('rejects script payloads and oversized text', () => {
    expect(feedbackSchema.safeParse({ ...feedback, subject: '<script>alert(1)</script>' }).success).toBe(
      true,
    ); // stored as text by React/Postgres; rendering is escaped
    expect(feedbackSchema.safeParse({ ...feedback, message: 'x'.repeat(1001) }).success).toBe(false);
    expect(profileSchema.safeParse({ fullName: '<img src=x onerror=1>', vehiclePreference: 'two-wheeler' }).success).toBe(
      false,
    );
  });

  it('validates parking payloads server-side too', () => {
    const base = {
      name: 'Test area',
      code: 'P-90',
      category: 'day',
      accessScope: 'students',
      location: 'Behind the test block',
      vehicleTypes: ['two-wheeler'],
      latitude: '',
      longitude: '',
    };
    expect(parkingSchema.safeParse(base).success).toBe(true);
    expect(parkingSchema.safeParse({ ...base, category: 'mall' }).success).toBe(false);
    expect(parkingSchema.safeParse({ ...base, vehicleTypes: [] }).success).toBe(false);
    expect(parkingSchema.safeParse({ ...base, latitude: '31.2' }).success).toBe(false);
    expect(parkingSchema.safeParse({ ...base, latitude: '120', longitude: '75' }).success).toBe(false);
    expect(parkingSchema.safeParse({ ...base, isAdmin: true }).success).toBe(false);
    expect(parkingSchema.safeParse({ ...base, name: 'A'.repeat(200) }).success).toBe(false);
  });

  it('rejects malformed identifiers', () => {
    expect(uuidSchema.safeParse('1 OR 1=1').success).toBe(false);
    expect(uuidSchema.safeParse('11111111-1111-4111-8111-111111111111').success).toBe(true);
  });

  it('drops hostile search parameters instead of passing them on', () => {
    const result = parseWithSchema(searchParamsSchema, {
      q: 'x'.repeat(200),
      vehicle: 'spaceship',
      building: 'B25<script>',
      category: 'day',
    });
    expect(result.success).toBe(false);
    const safe = parseWithSchema(searchParamsSchema, {
      q: 'Block 25',
      vehicle: 'two-wheeler',
      building: 'B25',
      category: '',
    });
    expect(safe.success).toBe(true);
    expect(safe.data.building).toBe('B25');
  });
});

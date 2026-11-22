import { describe, expect, it } from 'vitest';
import { availabilitySummaryText, resolveAvailability, summariseAvailability } from './availability';
import { distanceInMetres, placeholderPosition, hasVerifiedCoordinates, directionsUrl, formatDistance } from './geo';
import { parkingLocations } from '../data/parkingDataset';

describe('availability', () => {
  it('falls back to unknown when no record exists', () => {
    const result = resolveAvailability({});
    expect(result.status).toBe('unknown');
    expect(result.label).toBe('Availability unknown');
    expect(result.isRecorded).toBe(false);
  });

  it('keeps unverified source records labelled as unverified', () => {
    const result = resolveAvailability(parkingLocations[0]);
    expect(result.status).toBe('unverified');
    expect(result.label).toBe('Unverified');
    expect(result.isActionable).toBe(false);
  });

  it('flags a recorded status older than a day as stale', () => {
    const result = resolveAvailability({
      availability: {
        status: 'available',
        updatedAt: new Date(Date.now() - 30 * 60 * 60 * 1000).toISOString(),
      },
    });
    expect(result.isStale).toBe(true);
    expect(availabilitySummaryText({ availability: { status: 'available' } })).toMatch(/Recorded as available/);
  });

  it('summarises the whole catalogue', () => {
    const counts = summariseAvailability(parkingLocations);
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
    expect(total).toBe(parkingLocations.length);
  });
});

describe('geo helpers', () => {
  it('measures a known short distance', () => {
    const metres = distanceInMetres({ lat: 31.25, lng: 75.7 }, { lat: 31.25, lng: 75.701 });
    expect(metres).toBeGreaterThan(80);
    expect(metres).toBeLessThan(120);
    expect(formatDistance(metres)).toMatch(/m$/);
  });

  it('produces deterministic, distinct placeholder positions', () => {
    const first = placeholderPosition(0, 35);
    const second = placeholderPosition(1, 35);
    expect(placeholderPosition(0, 35)).toEqual(first);
    expect(first).not.toEqual(second);
  });

  it('refuses directions until coordinates are verified', () => {
    const unverified = { latitude: 31.25, longitude: 75.7, coordinatesVerified: false };
    expect(hasVerifiedCoordinates(unverified)).toBe(false);
    expect(directionsUrl(unverified)).toBeNull();

    const verified = { ...unverified, coordinatesVerified: true };
    expect(hasVerifiedCoordinates(verified)).toBe(true);
    expect(directionsUrl(verified)).toContain('openstreetmap.org/directions');
  });
});

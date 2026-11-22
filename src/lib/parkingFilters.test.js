import { describe, expect, it } from 'vitest';
import {
  filterAndRankParking,
  hasActiveFilters,
  matchesBuilding,
  matchesQuery,
  matchesVehicle,
} from './parkingFilters';
import { buildings, parkingLocations } from '../data/parkingDataset';

const buildingsByCode = buildings.reduce((acc, building) => {
  acc[building.code] = building;
  return acc;
}, {});

const byCode = (code) => parkingLocations.find((location) => location.code === code);

describe('parking filters', () => {
  it('keeps only areas that accept the selected vehicle', () => {
    const results = filterAndRankParking(parkingLocations, buildingsByCode, {
      vehicleType: 'two-wheeler',
    });
    expect(results.length).toBeGreaterThan(0);
    expect(
      results.every(
        (location) =>
          location.vehicleTypes.includes('two-wheeler') ||
          location.vehicleTypes.includes('not-specified'),
      ),
    ).toBe(true);
    expect(results.some((location) => location.code === 'DES-01')).toBe(false);
  });

  it('treats "not specified" vehicle areas as possible matches', () => {
    expect(matchesVehicle(byCode('SUP-01'), 'four-wheeler')).toBe(true);
    expect(matchesVehicle(byCode('DAY-01'), 'bicycle')).toBe(false);
  });

  it('filters by every building an area serves', () => {
    const western = parkingLocations.filter((location) => matchesBuilding(location, 'B25'));
    const codes = western.map((location) => location.code);
    expect(codes).toContain('DAY-06');
    expect(codes).not.toContain('DAY-09');
  });

  it('finds areas by parking code and block number', () => {
    expect(matchesQuery(byCode('DAY-04'), 'P-13', buildingsByCode)).toBe(true);
    expect(matchesQuery(byCode('DAY-04'), 'block 25', buildingsByCode)).toBe(true);
    expect(matchesQuery(byCode('DAY-04'), 'zzzz', buildingsByCode)).toBe(false);
  });

  it('applies vehicle, building and access filters together', () => {
    const results = filterAndRankParking(parkingLocations, buildingsByCode, {
      vehicleType: 'four-wheeler',
      buildingCode: 'B01',
      accessScope: 'students',
    });
    expect(results.length).toBe(1);
    expect(results[0].code).toBe('DAY-01');
  });

  it('ranks a recorded-available area above an occupied one', () => {
    const sample = [
      { ...byCode('DAY-01'), availability: { status: 'occupied' } },
      { ...byCode('DAY-04'), availability: { status: 'available' } },
    ];
    const ranked = filterAndRankParking(sample, buildingsByCode, { vehicleType: 'four-wheeler' });
    expect(ranked[0].code).toBe('DAY-04');
  });

  it('returns an empty list when nothing matches', () => {
    const results = filterAndRankParking(parkingLocations, buildingsByCode, { query: 'not-a-place' });
    expect(results).toEqual([]);
  });

  it('detects active filters', () => {
    expect(hasActiveFilters({})).toBe(false);
    expect(hasActiveFilters({ vehicleType: 'two-wheeler' })).toBe(true);
  });
});

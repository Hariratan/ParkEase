import { describe, expect, it } from 'vitest';
import {
  createIdempotencyKey,
  durationOptions,
  extensionOptions,
  formatCountdown,
  formatDurationLeft,
  paginate,
  remainingMs,
  slotVisualState,
  summariseSlots,
  bookingStatusMeta,
} from './booking';

describe('slot visual state', () => {
  it('marks my own hold as selected even though it is held', () => {
    expect(slotVisualState({ status: 'held', heldByMe: true })).toBe('myhold');
    expect(slotVisualState({ status: 'held', heldByMe: false })).toBe('held');
  });

  it('maps each server status', () => {
    expect(slotVisualState({ status: 'available' })).toBe('available');
    expect(slotVisualState({ status: 'booked' })).toBe('booked');
    expect(slotVisualState({ status: 'inactive' })).toBe('inactive');
  });

  it('treats a missing slot as unavailable', () => {
    expect(slotVisualState(null)).toBe('inactive');
  });
});

describe('duration options', () => {
  it('lists whole hours between the configured minimum and maximum', () => {
    expect(durationOptions(1, 6)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(durationOptions(2, 4)).toEqual([2, 3, 4]);
  });

  it('never returns an empty or unbounded list', () => {
    expect(durationOptions(1, 1)).toEqual([1]);
    expect(durationOptions(6, 2)).toEqual([6]);
    expect(durationOptions(1, 99).length).toBe(24);
  });
});

describe('countdowns', () => {
  it('never goes negative', () => {
    expect(remainingMs('2026-01-01T00:00:00Z', new Date('2026-01-02T00:00:00Z').getTime())).toBe(0);
    expect(remainingMs(null)).toBe(0);
  });

  it('formats the hold countdown as mm:ss', () => {
    expect(formatCountdown(0)).toBe('00:00');
    expect(formatCountdown(59_000)).toBe('00:59');
    expect(formatCountdown(185_000)).toBe('03:05');
  });

  it('formats remaining booking time in words', () => {
    expect(formatDurationLeft(0)).toBe('Ended');
    expect(formatDurationLeft(30 * 60_000)).toBe('30 min left');
    expect(formatDurationLeft(2 * 3600_000)).toBe('2h left');
    expect(formatDurationLeft(2 * 3600_000 + 15 * 60_000)).toBe('2h 15m left');
  });
});

describe('pagination', () => {
  it('splits a large grid into pages', () => {
    const page = paginate(Array.from({ length: 150 }, (_, index) => index), 3, 60);
    expect(page.page).toBe(3);
    expect(page.pages).toBe(3);
    expect(page.items.length).toBe(30);
    expect(page.from).toBe(121);
  });

  it('clamps out-of-range pages and handles an empty list', () => {
    expect(paginate([1, 2, 3], 9, 2).page).toBe(2);
    expect(paginate([], 1, 60)).toMatchObject({ items: [], pages: 1, from: 0, to: 0 });
  });
});

describe('summaries and labels', () => {
  it('counts slots by visual state', () => {
    const summary = summariseSlots([
      { status: 'available' },
      { status: 'booked' },
      { status: 'held', heldByMe: true },
      { status: 'inactive' },
    ]);
    expect(summary).toEqual({ available: 1, booked: 1, held: 0, myhold: 1, inactive: 1 });
  });

  it('labels booking statuses', () => {
    expect(bookingStatusMeta('active').label).toBe('Active');
    expect(bookingStatusMeta('nonsense').label).toBe('Unknown');
  });
});

describe('extensions', () => {
  it('stops at the maximum total length', () => {
    expect(extensionOptions({ durationHours: 2, maxDurationHours: 6, maxExtensionHours: 3 })).toEqual([1, 2, 3]);
    expect(extensionOptions({ durationHours: 5, maxDurationHours: 6, maxExtensionHours: 3 })).toEqual([1]);
    expect(extensionOptions({ durationHours: 6, maxDurationHours: 6, maxExtensionHours: 3 })).toEqual([]);
  });
});

describe('idempotency keys', () => {
  it('creates a unique, prefixed key', () => {
    const first = createIdempotencyKey();
    const second = createIdempotencyKey();
    expect(first).toMatch(/^bk-/);
    expect(first).not.toBe(second);
  });
});

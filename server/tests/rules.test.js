import { describe, expect, it } from 'vitest';
import { canMove, deliveryDueDate, nextStatuses, slotsOverlap } from '../src/lib/rules.js';
import { formatDay, isValidDay, parseDay, today } from '../src/lib/dates.js';

describe('status pipeline', () => {
  it('allows the normal path from enquiry to delivered', () => {
    expect(canMove('enquiry', 'confirmed')).toBe(true);
    expect(canMove('confirmed', 'shot')).toBe(true);
    expect(canMove('shot', 'editing')).toBe(true);
    expect(canMove('editing', 'delivered')).toBe(true);
  });

  it('refuses skipped or backward steps', () => {
    expect(canMove('enquiry', 'shot')).toBe(false);
    expect(canMove('editing', 'confirmed')).toBe(false);
    expect(canMove('shot', 'cancelled')).toBe(false);
  });

  it('treats delivered and cancelled as final', () => {
    expect(nextStatuses('delivered')).toEqual([]);
    expect(nextStatuses('cancelled')).toEqual([]);
  });

  it('returns an empty list for an unknown status', () => {
    expect(canMove('archived', 'enquiry')).toBe(false);
    expect(nextStatuses('archived')).toEqual([]);
  });
});

describe('slot overlap', () => {
  it('a full day clashes with every slot', () => {
    expect(slotsOverlap('full_day', 'morning')).toBe(true);
    expect(slotsOverlap('evening', 'full_day')).toBe(true);
  });

  it('morning and evening can share a day', () => {
    expect(slotsOverlap('morning', 'evening')).toBe(false);
    expect(slotsOverlap('morning', 'morning')).toBe(true);
  });
});

describe('dates', () => {
  it('accepts only real calendar days', () => {
    expect(isValidDay('2026-12-20')).toBe(true);
    expect(isValidDay('2028-02-29')).toBe(true);
    expect(isValidDay('2026-02-30')).toBe(false);
    expect(isValidDay('20-12-2026')).toBe(false);
  });

  it('works out the delivery date from the event type', () => {
    const due = deliveryDueDate('wedding', parseDay('2026-12-20'));
    expect(formatDay(due)).toBe('2027-02-03');
    expect(formatDay(deliveryDueDate('corporate', parseDay('2026-12-25')))).toBe('2027-01-04');
  });

  it("uses the studio's date, not the server's", () => {
    // 20:00 UTC on 31 Dec is already 1 Jan in India.
    expect(formatDay(today(new Date('2026-12-31T20:00:00Z')))).toBe('2027-01-01');
  });
});

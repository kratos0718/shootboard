import { config } from '../config.js';

// An event date is a calendar day, not a moment in time. Every day is stored as
// midnight UTC, so "2026-12-20" is the same value on any server and two days
// can be compared with a plain equality check.

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function parseDay(text) {
  return new Date(`${text}T00:00:00.000Z`);
}

export function formatDay(date) {
  return date.toISOString().slice(0, 10);
}

// True only for a real calendar day such as 2026-02-28 (2026-02-30 is rejected).
export function isValidDay(text) {
  if (!DAY_PATTERN.test(text)) return false;
  const date = parseDay(text);
  return !Number.isNaN(date.getTime()) && formatDay(date) === text;
}

export function addDays(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

// Today's date as the studio sees it. The server may run in UTC, but at 2 a.m.
// in India it is already the next day for the studio.
export function today(now = new Date()) {
  // The en-CA locale formats dates as YYYY-MM-DD.
  const text = now.toLocaleDateString('en-CA', { timeZone: config.studioTimeZone });
  return parseDay(text);
}

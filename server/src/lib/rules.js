// The studio's business rules. They are plain functions with no database
// access, so they are easy to read and to unit test.
import { addDays } from './dates.js';

export const EVENT_TYPES = ['wedding', 'pre_wedding', 'engagement', 'birthday', 'corporate', 'other'];

// How many days after the event the edited photos and video are promised.
export const DELIVERY_DAYS = {
  wedding: 45,
  pre_wedding: 21,
  engagement: 21,
  birthday: 14,
  corporate: 10,
  other: 14,
};

export const SLOTS = ['morning', 'evening', 'full_day'];

export const STATUSES = ['enquiry', 'confirmed', 'shot', 'editing', 'delivered', 'cancelled'];

// The only moves a booking can make. Anything else is refused.
export const TRANSITIONS = {
  enquiry: ['confirmed', 'cancelled'],
  confirmed: ['shot', 'cancelled'],
  shot: ['editing'],
  editing: ['delivered'],
  delivered: [],
  cancelled: [],
};

// A crew member is only committed to a date once the booking is confirmed.
// Enquiries do not hold a date, and cancelled bookings release it.
export const BLOCKING_STATUSES = ['confirmed'];

// Finished bookings are kept as a record and cannot be edited.
export const LOCKED_STATUSES = ['delivered', 'cancelled'];

export function canMove(from, to) {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function nextStatuses(status) {
  return TRANSITIONS[status] ?? [];
}

// A full-day shoot clashes with everything that day. Morning and evening
// shoots only clash with the same slot.
export function overlappingSlots(slot) {
  return slot === 'full_day' ? SLOTS : [slot, 'full_day'];
}

export function slotsOverlap(a, b) {
  return overlappingSlots(a).includes(b);
}

export function deliveryDueDate(eventType, eventDate) {
  return addDays(eventDate, DELIVERY_DAYS[eventType]);
}

import { z } from 'zod';
import { EVENT_TYPES, SLOTS, STATUSES } from '../lib/rules.js';
import { CREW_ROLES } from '../models/Crew.js';
import { isValidDay } from '../lib/dates.js';

// Shared building blocks
const day = z.string().refine(isValidDay, 'Use a real date in the format YYYY-MM-DD');
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Not a valid id');
// Indian mobile numbers: 10 digits starting with 6, 7, 8 or 9
const mobile = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number');

// Auth
export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name is too short').max(60),
    email: z.string().trim().toLowerCase().email('Enter a valid email'),
    password: z.string().min(8, 'Password needs at least 8 characters').max(72),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Enter a valid email'),
    password: z.string().min(1, 'Password is required'),
  })
  .strict();

// Crew
export const crewCreateSchema = z
  .object({
    name: z.string().trim().min(2, 'Name is too short').max(60),
    role: z.enum(CREW_ROLES),
    phone: z.union([mobile, z.literal('')]).optional(),
  })
  .strict();

export const crewUpdateSchema = crewCreateSchema
  .extend({ active: z.boolean() })
  .partial()
  .strict();

// Bookings
const bookingFields = {
  clientName: z.string().trim().min(2, 'Client name is too short').max(80),
  clientPhone: mobile,
  eventType: z.enum(EVENT_TYPES),
  eventDate: day,
  slot: z.enum(SLOTS),
  venue: z.string().trim().min(2, 'Venue is too short').max(120),
  crew: z
    .array(objectId)
    .max(6, 'At most 6 crew members per booking')
    .refine((ids) => new Set(ids).size === ids.length, 'The same crew member is listed twice'),
  notes: z.string().trim().max(1000),
};

// .strict() rejects unknown fields, so a client cannot set status or
// deliveryDue directly through these endpoints.
export const bookingCreateSchema = z
  .object({ ...bookingFields, crew: bookingFields.crew.default([]), notes: bookingFields.notes.default('') })
  .strict();

export const bookingUpdateSchema = z
  .object(bookingFields)
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0, 'Nothing to update');

export const statusChangeSchema = z
  .object({
    status: z.enum(STATUSES),
    note: z.string().trim().max(300).optional(),
  })
  .strict();

export const bookingQuerySchema = z
  .object({
    status: z.enum(STATUSES).optional(),
    eventType: z.enum(EVENT_TYPES).optional(),
    from: day.optional(),
    to: day.optional(),
    q: z.string().trim().max(80).optional(),
    when: z.enum(['upcoming', 'past', 'all']).default('all'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  // YYYY-MM-DD strings sort the same way as the dates they stand for.
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: '"from" must be on or before "to"',
    path: ['to'],
  });

export const idParamSchema = z.object({ id: objectId });

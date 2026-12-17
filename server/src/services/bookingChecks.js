import { Booking } from '../models/Booking.js';
import { Crew } from '../models/Crew.js';
import { BLOCKING_STATUSES, overlappingSlots } from '../lib/rules.js';
import { formatDay } from '../lib/dates.js';
import { HttpError } from '../lib/httpError.js';

// Every crew id on a booking must belong to an active crew member.
export async function assertCrewAvailable(crewIds) {
  if (crewIds.length === 0) return;
  const found = await Crew.find({ _id: { $in: crewIds }, active: true }).select('_id');
  if (found.length !== crewIds.length) {
    throw new HttpError(400, 'One or more crew members do not exist or are inactive', [
      { field: 'crew', message: 'Pick active crew members only' },
    ]);
  }
}

// Finds confirmed bookings on the same day, in an overlapping slot, that share
// at least one crew member with this booking.
export async function findClashes({ bookingId, eventDate, slot, crew }) {
  if (crew.length === 0) return [];
  return Booking.find({
    _id: { $ne: bookingId },
    status: { $in: BLOCKING_STATUSES },
    eventDate,
    slot: { $in: overlappingSlots(slot) },
    crew: { $in: crew },
  })
    .populate('crew', 'name')
    .select('clientName eventDate slot crew');
}

// Refuses the change with 409 and says exactly who is double-booked where.
export async function assertNoClash(booking) {
  const clashes = await findClashes({
    bookingId: booking._id,
    eventDate: booking.eventDate,
    slot: booking.slot,
    crew: booking.crew,
  });
  if (clashes.length === 0) return;

  const wanted = new Set(booking.crew.map((id) => id.toString()));
  const details = clashes.flatMap((other) =>
    other.crew
      .filter((member) => wanted.has(member._id.toString()))
      .map((member) => ({
        field: 'crew',
        message: `${member.name} is already booked for ${other.clientName} on ${formatDay(other.eventDate)} (${other.slot.replace('_', ' ')})`,
        bookingId: other._id.toString(),
      })),
  );
  throw new HttpError(409, 'Crew double-booking', details);
}
